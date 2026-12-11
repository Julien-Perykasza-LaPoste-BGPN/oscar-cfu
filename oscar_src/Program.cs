using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Xml;
using System.Xml.Schema;

[assembly: AssemblyTitle("OSCAR v1")]
[assembly: AssemblyProduct("OSCAR - Outil de Suivi Comptable et d'Administration des Reglements")]
[assembly: AssemblyVersion("1.0.0.0")]

namespace Oscar
{
    static partial class Program
    {
        const int DefaultPort = 47831;
        const int PortCount = 20;
        const string PesNamespace = "http://www.minefi.gouv.fr/cp/helios/pes_v2/Rev0/aller";
        static readonly string BaseDir = AppDomain.CurrentDomain.BaseDirectory;
        static readonly string PortFile = Path.Combine(BaseDir, "OSCAR_donnees", "oscar-port.txt");
        static int Port = DefaultPort;
        static string Url = "http://127.0.0.1:" + DefaultPort + "/";
        static DateTime lastPing = DateTime.UtcNow;
        static bool pinged;
        static volatile bool quitRequested;
        static XmlSchemaSet schemas;
        static bool schemasLoaded;
        static string loadedPesSchemaVersion = "";
        static string pesSchemaWarning = "";
        static string pesSchemaLoadError = "";
        static readonly object schemaLock = new object();
        static XmlSchemaSet budgetSchemas;
        static readonly object budgetSchemaLock = new object();

        [STAThread]
        static int Main()
        {
            bool alreadyRunning = false;
            Exception failure = null;
            // OSCAR_SANS_PORT=1 force le mode sans port (diagnostic).
            HttpListener listener = Environment.GetEnvironmentVariable("OSCAR_SANS_PORT") == "1" ? null : StartListener(out alreadyRunning, out failure);
            if (alreadyRunning) return 0;

            Process window;
            if (listener != null)
            {
                Thread server = new Thread(delegate() { Serve(listener); });
                server.IsBackground = true;
                server.Start();
                window = OpenWindow();
            }
            else
            {
                // Aucun port utilisable : repli sans port (voir PipeHost.cs).
                if (!PipeAcquireInstance())
                {
                    PipeFocusExisting();
                    return 0;
                }
                string error;
                window = PipeStart(out error);
                if (window == null)
                {
                    MessageBox.Show("OSCAR n'a pas pu demarrer.\n\nServeur local (ports " + DefaultPort + " a " + (DefaultPort + PortCount - 1) + ") : " +
                        (failure != null ? failure.Message : "indisponible") + "\nMode sans port : " + error +
                        "\n\nFermez les autres programmes (VPN, Docker, WSL...) ou redemarrez le poste, puis relancez OSCAR.", "OSCAR v1", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return 0;
                }
            }
            // Compile les schémas XSD en tâche de fond pour que la première validation PES ne soit pas lente.
            ThreadPool.QueueUserWorkItem(delegate { GetSchemas(); });

            DateTime started = DateTime.UtcNow;
            while (true)
            {
                Thread.Sleep(1000);
                if (quitRequested) break;
                double silence = (DateTime.UtcNow - lastPing).TotalSeconds;
                bool windowClosed = window != null && window.HasExited;
                if (pinged && windowClosed && silence > 15) break;
                if (pinged && silence > 180) break;
                if (!pinged && (DateTime.UtcNow - started).TotalSeconds > 90) break;
            }
            if (listener != null) listener.Stop();
            return 0;
        }

        [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int command);
        [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hWnd, int index);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc callback, IntPtr lParam);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hWnd, StringBuilder text, int maxCount);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);
        // Le port est celui memorise dans OSCAR_donnees (les donnees du navigateur sont rattachees a l'adresse), sinon 47831, puis les suivants.
        static List<int> CandidatePorts()
        {
            List<int> ports = new List<int>();
            try
            {
                int saved;
                if (File.Exists(PortFile) && int.TryParse(File.ReadAllText(PortFile).Trim(), out saved) && saved >= DefaultPort && saved < DefaultPort + PortCount) ports.Add(saved);
            }
            catch (Exception) { }
            for (int port = DefaultPort; port < DefaultPort + PortCount; port++) if (!ports.Contains(port)) ports.Add(port);
            return ports;
        }

        static bool IsOscarRunning(int port)
        {
            try
            {
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/ping");
                request.Method = "POST";
                request.ContentLength = 0;
                request.Proxy = null;
                request.Timeout = 1500;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse()) return response.StatusCode == HttpStatusCode.NoContent;
            }
            catch (Exception) { return false; }
        }

        // Demarre le serveur local. Un port occupe ou reserve par Windows ne doit pas laisser une fenetre vide : on essaie les ports suivants.
        // Retourne null si une autre instance d'OSCAR tourne deja (alreadyRunning, sa fenetre est rouverte) ou si aucun port n'est utilisable (mode sans port).
        static HttpListener StartListener(out bool alreadyRunning, out Exception last)
        {
            alreadyRunning = false;
            last = null;
            foreach (int candidate in CandidatePorts())
            {
                string url = "http://127.0.0.1:" + candidate + "/";
                HttpListener listener = new HttpListener();
                listener.Prefixes.Add(url);
                try
                {
                    listener.Start();
                }
                catch (Exception ex)
                {
                    last = ex;
                    listener.Close();
                    if (IsOscarRunning(candidate))
                    {
                        Port = candidate;
                        Url = url;
                        OpenWindow();
                        if (maximizer != null) maximizer.Join();
                        alreadyRunning = true;
                        return null;
                    }
                    continue;
                }
                Port = candidate;
                Url = url;
                try
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(PortFile));
                    File.WriteAllText(PortFile, candidate.ToString(CultureInfo.InvariantCulture));
                }
                catch (Exception) { }
                return listener;
            }
            return null;
        }

        delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        // Fenetre d'application OSCAR : titre "OSCAR v1..." ET processus navigateur (evite de confondre avec un autre programme qui afficherait le meme titre).
        static bool IsOscarWindow(IntPtr handle)
        {
            if (!IsWindowVisible(handle)) return false;
            StringBuilder title = new StringBuilder(256);
            GetWindowText(handle, title, title.Capacity);
            if (!title.ToString().StartsWith("OSCAR v1", StringComparison.Ordinal)) return false;
            uint pid;
            GetWindowThreadProcessId(handle, out pid);
            try
            {
                string name = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
                return name == "msedge" || name == "chrome";
            }
            catch (Exception) { return false; }
        }

        // Le plein ecran du navigateur (F11) supprime la barre de titre.
        static bool HasTitleBar(IntPtr handle)
        {
            return (GetWindowLong(handle, -16) & 0xC00000) == 0xC00000;
        }

        // Envoie F11 directement au contenu du navigateur : cela fonctionne sans que la fenetre ait le focus.
        static void ToggleBrowserFullScreen(IntPtr window)
        {
            IntPtr target = IntPtr.Zero;
            EnumChildWindows(window, delegate(IntPtr child, IntPtr lParam)
            {
                StringBuilder name = new StringBuilder(128);
                GetClassName(child, name, name.Capacity);
                if (name.ToString() == "Chrome_RenderWidgetHostHWND") target = child;
                return true;
            }, IntPtr.Zero);
            if (target == IntPtr.Zero) return;
            PostMessage(target, 0x100, new IntPtr(0x7A), new IntPtr(0x003B0001));
            PostMessage(target, 0x101, new IntPtr(0x7A), new IntPtr(unchecked((int)0xC03B0001)));
        }

        static Thread maximizer;

        static Icon smallIcon, bigIcon;

        static void SetWindowIcons(IntPtr handle)
        {
            if (smallIcon == null)
            {
                using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("favicon.ico"))
                {
                    byte[] data = new byte[resource.Length];
                    int read = 0;
                    while (read < data.Length) read += resource.Read(data, read, data.Length - read);
                    smallIcon = new Icon(new MemoryStream(data), 16, 16);
                    bigIcon = new Icon(new MemoryStream(data), 32, 32);
                }
            }
            SendMessage(handle, 0x80, IntPtr.Zero, smallIcon.Handle);
            SendMessage(handle, 0x80, new IntPtr(1), bigIcon.Handle);
        }

        // Edge ignore souvent --start-maximized quand le profil memorise deja une taille : on maximise donc la fenetre apres son ouverture
        // (et on quitte le plein ecran F11 s'il avait ete memorise). L'icone est imposee de facon repetee car Edge peut la reinitialiser.
        static void MaximizeWindowWhenReady()
        {
            maximizer = new Thread(delegate()
            {
                int passes = 0;
                int presses = 0;
                bool adjusted = false;
                for (int attempt = 0; attempt < 40 || (passes > 0 && passes < 60); attempt++)
                {
                    Thread.Sleep(500);
                    bool found = false;
                    EnumWindows(delegate(IntPtr handle, IntPtr lParam)
                    {
                        if (!IsIconic(handle) && IsOscarWindow(handle))
                        {
                            SetWindowIcons(handle);
                            // Fenetre maximisee (barre de titre conservee pour deplacer OSCAR d'un ecran a l'autre) : on ne le force qu'a l'ouverture.
                            if (passes >= 2 && !adjusted)
                            {
                                if (HasTitleBar(handle))
                                {
                                    adjusted = true;
                                    if (!IsZoomed(handle)) ShowWindow(handle, 3);
                                }
                                else if (presses < 4 && passes % 3 == 2)
                                {
                                    presses++;
                                    ToggleBrowserFullScreen(handle);
                                }
                            }
                            found = true;
                        }
                        return true;
                    }, IntPtr.Zero);
                    if (found) passes++;
                    if (passes >= 60) return;
                }
            });
            maximizer.IsBackground = true;
            maximizer.Start();
        }

        static Process OpenWindow()
        {
            MaximizeWindowWhenReady();
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Edge\Application\msedge.exe")
            };
            foreach (string browser in candidates)
            {
                if (!File.Exists(browser)) continue;
                // Profil dedie a cote de l'exe : les donnees (factures, mandats, fournisseurs, identifiants Helios) restent dans le dossier portable.
                string profile = Path.Combine(BaseDir, "OSCAR_donnees");
                string args = "--app=" + Url + " --user-data-dir=\"" + profile + "\" --no-first-run --no-default-browser-check --start-maximized";
                try
                {
                    return Process.Start(new ProcessStartInfo(browser, args) { UseShellExecute = false });
                }
                catch (Exception) { }
            }
            try
            {
                Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true });
            }
            catch (Exception ex)
            {
                MessageBox.Show("Impossible d'ouvrir le navigateur. Ouvrez " + Url + " manuellement.\n\n" + ex.Message, "OSCAR v1");
            }
            return null;
        }

        static void Serve(HttpListener listener)
        {
            while (listener.IsListening)
            {
                HttpListenerContext context;
                try { context = listener.GetContext(); }
                catch (Exception) { return; }
                ThreadPool.QueueUserWorkItem(delegate { HandleHttp(context); });
            }
        }

        // Requete/reponse independantes du transport : HttpListener (port local) ou interception du navigateur par tuyau (aucun port).
        internal sealed class Ctx
        {
            public string Method = "GET";
            public string Host = "";
            public string Path = "/";
            public System.Collections.Specialized.NameValueCollection Query = new System.Collections.Specialized.NameValueCollection();
            public string IfNoneMatch = "";
            public string AcceptEncoding = "";
            public byte[] Body = new byte[0];
            public int Status = 200;
            public string ContentType = "text/plain";
            public List<KeyValuePair<string, string>> Headers = new List<KeyValuePair<string, string>>();
            public byte[] Data = new byte[0];
            public string BodyText()
            {
                using (StreamReader reader = new StreamReader(new MemoryStream(Body), Encoding.UTF8)) return reader.ReadToEnd();
            }
        }

        static void HandleHttp(HttpListenerContext context)
        {
            Ctx ctx = new Ctx();
            try
            {
                ctx.Method = context.Request.HttpMethod;
                ctx.Host = context.Request.Headers["Host"] ?? "";
                ctx.Path = context.Request.Url.AbsolutePath;
                ctx.Query = context.Request.QueryString;
                ctx.IfNoneMatch = context.Request.Headers["If-None-Match"] ?? "";
                ctx.AcceptEncoding = context.Request.Headers["Accept-Encoding"] ?? "";
                if (context.Request.HasEntityBody)
                    using (MemoryStream buffer = new MemoryStream())
                    {
                        context.Request.InputStream.CopyTo(buffer);
                        ctx.Body = buffer.ToArray();
                    }
                Handle(ctx);
                context.Response.StatusCode = ctx.Status;
                context.Response.ContentType = ctx.ContentType;
                foreach (KeyValuePair<string, string> header in ctx.Headers) context.Response.Headers[header.Key] = header.Value;
                context.Response.ContentLength64 = ctx.Data.Length;
                if (ctx.Data.Length > 0) context.Response.OutputStream.Write(ctx.Data, 0, ctx.Data.Length);
                context.Response.OutputStream.Close();
            }
            catch (Exception)
            {
                try { context.Response.Abort(); } catch (Exception) { }
            }
        }

        internal static void Handle(Ctx context)
        {
            try
            {
                if (context.Host != "127.0.0.1:" + Port)
                {
                    Send(context, 403, "text/plain", "Interdit");
                    return;
                }
                string path = context.Path;
                if (path == "/api/ping")
                {
                    pinged = true;
                    lastPing = DateTime.UtcNow;
                    Send(context, 204, "text/plain", "");
                }
                else if (path == "/api/valider" && context.Method == "POST")
                {
                    string xml = context.BodyText();
                    pinged = true;
                    lastPing = DateTime.UtcNow;
                    XmlSchemaSet set = GetSchemas();
                    if (set == null) Send(context, 503, "text/plain", pesSchemaLoadError);
                    else Send(context, 200, "application/json", Validate(xml, set));
                }
                else if (path == "/api/valider-cfu" && context.Method == "POST")
                {
                    string schemaType = context.Query["schema"];
                    if (schemaType != "budgetaire")
                    {
                        Send(context, 400, "application/json", ToJson(new List<string> { "Type de schéma XSD inconnu." }, "1.0.21", ""));
                        return;
                    }
                    string xml = context.BodyText();
                    pinged = true;
                    lastPing = DateTime.UtcNow;
                    bool engineAvailable;
                    List<string> errors;
                    string warning;
                    ValidateBudgetXml(xml, out engineAvailable, out errors, out warning);
                    int status = !engineAvailable ? 503 : errors.Count > 0 ? 422 : 200;
                    Send(context, status, "application/json", ToJson(errors, "1.0.21", warning));
                }
                else if (path == "/api/quitter" && context.Method == "POST")
                {
                    Send(context, 204, "text/plain", "");
                    new Thread(CloseApplication).Start();
                }
                else if (path == "/api/versions")
                {
                    GetSchemas();
                    Send(context, 200, "application/json", "{\"pes\":" + JsonText(PesSchemaVersion()) +
                        ",\"warning\":" + JsonText(pesSchemaWarning) + ",\"error\":" + JsonText(pesSchemaLoadError) + "}");
                }
                else if (path == "/api/maj" && context.Method == "GET")
                {
                    Send(context, 200, "application/json", CheckUpdate(context.Query["cible"]));
                }
                else if (path == "/" || path == "/index.html")
                {
                    SendResource(context, "index.html", "text/html; charset=utf-8");
                }
                else if (path == "/favicon.ico")
                {
                    SendResource(context, "favicon.ico", "image/x-icon");
                }
                else if (path == "/logo-oscar.png" || path == "/logo-oscar-complet.png")
                {
                    SendResource(context, path.Substring(1), "image/png");
                }
                else if (path.EndsWith(".js", StringComparison.Ordinal) && path.IndexOf('/', 1) < 0)
                {
                    SendResource(context, path.Substring(1), "application/javascript; charset=utf-8");
                }
                else if (path.StartsWith("/carte/", StringComparison.Ordinal)) ServeMapFile(context, path);
                else Send(context, 404, "text/plain", "Introuvable");
            }
            catch (Exception)
            {
                try { Send(context, 500, "text/plain", "Erreur interne"); } catch (Exception) { }
            }
        }

        static readonly Dictionary<string, byte[]> resourceCache = new Dictionary<string, byte[]>();
        static readonly Dictionary<string, byte[]> gzipCache = new Dictionary<string, byte[]>();
        static readonly string BuildTag = Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N");

        // Les ressources embarquées sont lues une seule fois et gardées en mémoire (sans l'éventuel BOM UTF-8).
        static byte[] ResourceBytes(string name)
        {
            lock (resourceCache)
            {
                byte[] data;
                if (resourceCache.TryGetValue(name, out data)) return data;
                using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                {
                    if (resource == null) return null;
                    using (MemoryStream buffer = new MemoryStream())
                    {
                        resource.CopyTo(buffer);
                        data = buffer.ToArray();
                    }
                }
                if ((name.EndsWith(".html", StringComparison.Ordinal) || name.EndsWith(".js", StringComparison.Ordinal)) && data.Length >= 3 && data[0] == 0xEF && data[1] == 0xBB && data[2] == 0xBF)
                {
                    byte[] trimmed = new byte[data.Length - 3];
                    Buffer.BlockCopy(data, 3, trimmed, 0, trimmed.Length);
                    data = trimmed;
                }
                resourceCache[name] = data;
                return data;
            }
        }

        static byte[] Compressed(string name, byte[] data)
        {
            lock (gzipCache)
            {
                byte[] packed;
                if (gzipCache.TryGetValue(name, out packed)) return packed;
                using (MemoryStream buffer = new MemoryStream())
                {
                    using (System.IO.Compression.GZipStream zip = new System.IO.Compression.GZipStream(buffer, System.IO.Compression.CompressionMode.Compress))
                        zip.Write(data, 0, data.Length);
                    packed = buffer.ToArray();
                }
                gzipCache[name] = packed;
                return packed;
            }
        }

        // Le navigateur revalide à chaque fois (no-cache) mais reçoit un 304 tant que l'exécutable n'a pas changé.
        static void SendResource(Ctx context, string name, string contentType)
        {
            byte[] data = ResourceBytes(name);
            if (data == null)
            {
                Send(context, 404, "text/plain", "Introuvable");
                return;
            }
            string etag = "\"" + BuildTag + "-" + name + "\"";
            context.Headers.Add(new KeyValuePair<string, string>("ETag", etag));
            context.Headers.Add(new KeyValuePair<string, string>("Cache-Control", "no-cache"));
            if (context.IfNoneMatch == etag)
            {
                context.Status = 304;
                context.Data = new byte[0];
                return;
            }
            bool text = contentType.StartsWith("text/", StringComparison.Ordinal) || contentType.StartsWith("application/javascript", StringComparison.Ordinal);
            if (text)
            {
                context.Headers.Add(new KeyValuePair<string, string>("Vary", "Accept-Encoding"));
                if (context.AcceptEncoding.IndexOf("gzip", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    data = Compressed(name, data);
                    context.Headers.Add(new KeyValuePair<string, string>("Content-Encoding", "gzip"));
                }
            }
            context.Status = 200;
            context.ContentType = contentType;
            context.Data = data;
        }

        static void ServeMapFile(Ctx context, string urlPath)
        {
            string root = Path.GetFullPath(Path.Combine(BaseDir, "carte")) + Path.DirectorySeparatorChar;
            string file = Path.GetFullPath(Path.Combine(BaseDir, urlPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar)));
            if (!file.StartsWith(root, StringComparison.OrdinalIgnoreCase) || !File.Exists(file))
            {
                Send(context, 404, "text/plain", "Introuvable");
                return;
            }
            string extension = Path.GetExtension(file).ToLowerInvariant();
            string type = extension == ".js" ? "application/javascript"
                : extension == ".css" ? "text/css"
                : extension == ".png" ? "image/png"
                : extension == ".jpg" ? "image/jpeg"
                : "application/octet-stream";
            context.Status = 200;
            context.ContentType = type;
            context.Headers.Add(new KeyValuePair<string, string>("Cache-Control", "max-age=86400"));
            context.Data = File.ReadAllBytes(file);
        }

        static void Send(Ctx context, int status, string contentType, string body)
        {
            Send(context, status, contentType + "; charset=utf-8", Encoding.UTF8.GetBytes(body));
        }

        static void Send(Ctx context, int status, string contentType, byte[] data)
        {
            context.Status = status;
            context.ContentType = contentType;
            context.Headers.Add(new KeyValuePair<string, string>("Cache-Control", "no-store"));
            context.Data = data;
        }

        static bool TryParsePesSchemaVersion(string directory, out Version version)
        {
            string name = Path.GetFileName(directory);
            string text;
            if (name.StartsWith("schema_pes_", StringComparison.OrdinalIgnoreCase))
            {
                text = name.Substring("schema_pes_".Length);
            }
            else if (name.StartsWith("schemas_PES_v", StringComparison.OrdinalIgnoreCase))
            {
                text = name.Substring("schemas_PES_v".Length);
            }
            else
            {
                version = null;
                return false;
            }
            return Version.TryParse(text.Replace('_', '.'), out version);
        }

        static List<string> PesSchemaDirectories()
        {
            List<string> directories = new List<string>();
            if (Directory.Exists(BaseDir))
            {
                foreach (string directory in Directory.GetDirectories(BaseDir))
                {
                    Version version;
                    if (TryParsePesSchemaVersion(directory, out version)) directories.Add(directory);
                }
            }
            directories.Sort(delegate(string left, string right)
            {
                Version leftVersion, rightVersion;
                TryParsePesSchemaVersion(left, out leftVersion);
                TryParsePesSchemaVersion(right, out rightVersion);
                return rightVersion.CompareTo(leftVersion);
            });
            return directories;
        }

        static string PesSchemaVersion()
        {
            return loadedPesSchemaVersion;
        }

        static string JsonText(string value)
        {
            StringBuilder builder = new StringBuilder("\"");
            foreach (char c in value ?? "")
            {
                if (c == '"' || c == '\\') builder.Append('\\').Append(c);
                else if (c < ' ') builder.Append(' ');
                else builder.Append(c);
            }
            return builder.Append('"').ToString();
        }

        // Verification de version : les adresses sont fixes (aucune adresse fournie par la page).
        static string CheckUpdate(string target)
        {
            string url = target == "pes" ? "https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/le-protocole-dechange-standard-pes"
                : target == "cfu" ? "https://adullact.net/projects/cfu/" : null;
            if (url == null) return "{\"ok\":false,\"message\":\"Cible inconnue.\"}";
            try
            {
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)768 | SecurityProtocolType.Tls;
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
                request.UserAgent = "OSCAR-verification-version/1.0";
                request.Accept = "text/html,application/xhtml+xml";
                request.Timeout = 20000;
                request.AllowAutoRedirect = true;
                string html;
                using (WebResponse response = request.GetResponse())
                using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    html = reader.ReadToEnd();
                string text = System.Text.RegularExpressions.Regex.Replace(html, "(?s)<script.*?</script>|<style.*?</style>", " ");
                text = System.Text.RegularExpressions.Regex.Replace(text, "<[^>]+>", " ");
                text = WebUtility.HtmlDecode(text);
                text = System.Text.RegularExpressions.Regex.Replace(text, "\\s+", " ");
                if (text.IndexOf("Anubis", StringComparison.OrdinalIgnoreCase) >= 0 || text.IndexOf("not a bot", StringComparison.OrdinalIgnoreCase) >= 0)
                    return "{\"ok\":false,\"blocked\":true,\"message\":\"Le site refuse les verifications automatiques (protection anti-robot).\"}";
                string pattern = target == "pes" ? "Sch[e\u00e9]ma XSD\\s*(\\d+(?:\\.\\d+)+)" : "XSD[-\\s]+(\\d+(?:\\.\\d+)+)";
                Version latest = null;
                string latestText = null;
                foreach (System.Text.RegularExpressions.Match match in System.Text.RegularExpressions.Regex.Matches(text, pattern, System.Text.RegularExpressions.RegexOptions.IgnoreCase))
                {
                    Version version;
                    if (Version.TryParse(match.Groups[1].Value, out version) && (latest == null || version > latest))
                    {
                        latest = version;
                        latestText = match.Groups[1].Value;
                    }
                }
                if (latestText == null) return "{\"ok\":false,\"message\":\"Aucune version reconnue dans la page : son contenu a peut-etre change.\"}";
                return "{\"ok\":true,\"latest\":" + JsonText(latestText) + "}";
            }
            catch (Exception ex)
            {
                return "{\"ok\":false,\"message\":" + JsonText("Site injoignable : " + ex.Message) + "}";
            }
        }

        // Ferme la fenetre de l'application puis les processus du navigateur dedie a OSCAR (meme profil), et arrete le serveur.
        static void CloseApplication()
        {
            Thread.Sleep(400);
            EnumWindows(delegate(IntPtr handle, IntPtr lParam)
            {
                if (IsOscarWindow(handle)) PostMessage(handle, 0x10, IntPtr.Zero, IntPtr.Zero);
                return true;
            }, IntPtr.Zero);
            Thread.Sleep(2500);
            try
            {
                string profile = Path.Combine(BaseDir, "OSCAR_donnees");
                using (System.Management.ManagementObjectSearcher searcher = new System.Management.ManagementObjectSearcher("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'msedge.exe' OR Name = 'chrome.exe'"))
                    foreach (System.Management.ManagementObject item in searcher.Get())
                    {
                        string commandLine = item["CommandLine"] as string;
                        if (commandLine == null || commandLine.IndexOf(profile, StringComparison.OrdinalIgnoreCase) < 0) continue;
                        try { Process.GetProcessById(Convert.ToInt32(item["ProcessId"])).Kill(); } catch (Exception) { }
                    }
            }
            catch (Exception) { }
            quitRequested = true;
        }

        static XmlSchemaSet GetSchemas()
        {
            lock (schemaLock)
            {
                if (schemasLoaded) return schemas;
                List<string> directories = PesSchemaDirectories();
                List<string> failures = new List<string>();
                string preferredVersion = "";
                foreach (string directory in directories)
                {
                    Version version;
                    TryParsePesSchemaVersion(directory, out version);
                    string versionText = version.ToString();
                    if (preferredVersion.Length == 0) preferredVersion = versionText;
                    string path = Path.Combine(directory, @"PES_V2\Rev0\PES_Aller.xsd");
                    if (!File.Exists(path))
                    {
                        failures.Add(versionText + " : PES_Aller.xsd introuvable.");
                        continue;
                    }
                    try
                    {
                        XmlSchemaSet set = new XmlSchemaSet();
                        set.XmlResolver = new XmlUrlResolver();
                        set.Add(PesNamespace, path);
                        set.Compile();
                        schemas = set;
                        loadedPesSchemaVersion = versionText;
                        if (failures.Count > 0)
                        {
                            pesSchemaWarning = "Le schéma PES V2 " + preferredVersion + " n’a pas pu être chargé ; le schéma " +
                                loadedPesSchemaVersion + " est utilisé en repli. " + failures[0];
                        }
                        schemasLoaded = true;
                        return schemas;
                    }
                    catch (XmlSchemaException ex)
                    {
                        failures.Add(versionText + " : " + ex.Message);
                    }
                    catch (XmlException ex)
                    {
                        failures.Add(versionText + " : " + ex.Message);
                    }
                    catch (IOException ex)
                    {
                        failures.Add(versionText + " : " + ex.Message);
                    }
                    catch (UnauthorizedAccessException ex)
                    {
                        failures.Add(versionText + " : " + ex.Message);
                    }
                }
                schemasLoaded = true;
                pesSchemaLoadError = directories.Count == 0
                    ? "Aucun dossier de schéma PES reconnu ; schéma 5.31 requis."
                    : "Aucun schéma PES n’a pu être chargé. " + String.Join(" ", failures.ToArray());
                return null;
            }
        }

        static string Validate(string xml, XmlSchemaSet set)
        {
            List<string> errors = new List<string>();
            XmlReaderSettings settings = new XmlReaderSettings();
            settings.Schemas = set;
            settings.ValidationType = ValidationType.Schema;
            settings.ValidationFlags |= XmlSchemaValidationFlags.ReportValidationWarnings;
            settings.DtdProcessing = DtdProcessing.Prohibit;
            settings.XmlResolver = null;
            settings.ValidationEventHandler += delegate(object sender, ValidationEventArgs e)
            {
                if (errors.Count < 10) errors.Add("XSD : " + e.Message);
            };
            try
            {
                using (XmlReader reader = XmlReader.Create(new StringReader(xml), settings))
                    while (reader.Read()) { }
            }
            catch (XmlException ex)
            {
                errors.Add("XML mal forme : " + ex.Message);
            }
            if (errors.Count == 0) CheckCoherence(xml, errors);
            return ToJson(errors, loadedPesSchemaVersion, pesSchemaWarning);
        }

        static void ValidateBudgetXml(string xml, out bool engineAvailable, out List<string> errors, out string warning)
        {
            errors = new List<string>();
            warning = "";
            engineAvailable = false;

            string schemaPath = Path.Combine(BaseDir, "XSD-1.0.21", "CFU-XML", "SchemaCFU", "SchemaDocBudg", "DocumentBudgetaire.xsd");
            if (!File.Exists(schemaPath))
            {
                errors.Add("Schéma XSD 1.0.21 introuvable : XSD-1.0.21\\CFU-XML\\SchemaCFU\\SchemaDocBudg\\DocumentBudgetaire.xsd.");
                return;
            }

            XmlSchemaSet set;
            try
            {
                set = GetBudgetSchemas(schemaPath);
            }
            catch (XmlSchemaException ex)
            {
                errors.Add("Schéma XSD 1.0.21 inutilisable : " + ex.Message);
                return;
            }
            catch (XmlException ex)
            {
                errors.Add("Schéma XSD 1.0.21 illisible : " + ex.Message);
                return;
            }
            catch (IOException ex)
            {
                errors.Add("Schéma XSD 1.0.21 inaccessible : " + ex.Message);
                return;
            }
            catch (UnauthorizedAccessException ex)
            {
                errors.Add("Accès refusé au schéma XSD 1.0.21 : " + ex.Message);
                return;
            }

            engineAvailable = true;
            List<string> warnings = new List<string>();
            XmlReaderSettings settings = new XmlReaderSettings();
            settings.Schemas = set;
            settings.ValidationType = ValidationType.Schema;
            settings.ValidationFlags |= XmlSchemaValidationFlags.ReportValidationWarnings;
            settings.DtdProcessing = DtdProcessing.Prohibit;
            settings.XmlResolver = null;
            List<string> validationErrors = errors;
            settings.ValidationEventHandler += delegate(object sender, ValidationEventArgs e)
            {
                string message = e.Message + " (ligne " + e.Exception.LineNumber + ", colonne " + e.Exception.LinePosition + ")";
                if (e.Severity == XmlSeverityType.Error)
                {
                    if (validationErrors.Count < 10) validationErrors.Add("XSD : " + message);
                }
                else if (warnings.Count < 10)
                {
                    warnings.Add(message);
                }
            };
            try
            {
                using (XmlReader reader = XmlReader.Create(new StringReader(xml), settings))
                {
                    bool rootChecked = false;
                    while (reader.Read())
                    {
                        if (rootChecked || reader.NodeType != XmlNodeType.Element) continue;
                        rootChecked = true;
                        if (!set.GlobalElements.Contains(new XmlQualifiedName(reader.LocalName, reader.NamespaceURI)))
                        {
                            errors.Add("XSD : l'élément racine '" + reader.Name + "' n'est pas déclaré dans le schéma.");
                            return;
                        }
                    }
                }
            }
            catch (XmlException ex)
            {
                errors.Add("XML mal formé : " + ex.Message);
                return;
            }
            warning = String.Join(" ", warnings.ToArray());
        }

        static XmlSchemaSet GetBudgetSchemas(string schemaPath)
        {
            lock (budgetSchemaLock)
            {
                if (budgetSchemas != null) return budgetSchemas;

                List<string> loadErrors = new List<string>();
                XmlSchemaSet set = new XmlSchemaSet();
                set.XmlResolver = new XmlUrlResolver();
                set.ValidationEventHandler += delegate(object sender, ValidationEventArgs e)
                {
                    if (e.Severity == XmlSeverityType.Error) loadErrors.Add(e.Message);
                };
                set.Add(null, schemaPath);
                set.Compile();
                if (loadErrors.Count > 0) throw new XmlSchemaException(loadErrors[0], null);
                budgetSchemas = set;
                return set;
            }
        }

        static string V(XmlNode node)
        {
            XmlElement element = node as XmlElement;
            return element == null ? null : element.GetAttribute("V");
        }

        static XmlNode Child(XmlNode parent, string name)
        {
            return parent.SelectSingleNode("./*[local-name()='" + name + "']");
        }

        static void CheckCoherence(string xml, List<string> errors)
        {
            XmlDocument document = new XmlDocument();
            document.XmlResolver = null;
            document.LoadXml(xml);
            CultureInfo culture = CultureInfo.InvariantCulture;

            XmlNodeList bordereaux = document.SelectNodes("//*[local-name()='PES_DepenseAller']/*[local-name()='Bordereau']");
            if (bordereaux.Count == 0) { errors.Add("Aucun bordereau de depenses dans le fichier."); return; }

            HashSet<string> pjIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (XmlNode pj in document.SelectNodes("/*/*[local-name()='PES_PJ']/*[local-name()='PJ']"))
            {
                string id = V(Child(pj, "IdUnique"));
                if (!pjIds.Add(id)) errors.Add("Identifiant PJ duplique : " + id);
            }

            HashSet<string> pieceIds = new HashSet<string>(StringComparer.Ordinal);
            HashSet<string> bordIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (XmlNode bordereau in bordereaux)
            {
                XmlNode block = Child(bordereau, "BlocBordereau");
                string bordId = V(Child(block, "IdBord"));
                if (!bordIds.Add(bordId)) errors.Add("Numero de bordereau duplique : " + bordId);

                XmlNodeList pieces = bordereau.SelectNodes("./*[local-name()='Piece']");
                int declared = int.Parse(V(Child(block, "NbrPce")), culture);
                if (declared != pieces.Count) errors.Add("NbrPce (" + declared + ") ne correspond pas au nombre de mandats (" + pieces.Count + ").");

                decimal sumHt = 0, sumTva = 0;
                foreach (XmlNode piece in pieces)
                {
                    string pieceId = V(piece.SelectSingleNode("./*[local-name()='BlocPiece']/*[local-name()='InfoPce']/*[local-name()='IdPce']"));
                    if (!pieceIds.Add(pieceId)) errors.Add("Numero de mandat duplique : " + pieceId);

                    foreach (XmlNode reference in piece.SelectNodes(".//*[local-name()='PJRef']"))
                    {
                        string support = V(Child(reference, "Support"));
                        string refId = V(Child(reference, "IdUnique"));
                        if (support == "01" && !pjIds.Contains(refId)) errors.Add("La reference PJ electronique '" + refId + "' ne correspond a aucun fichier PES_PJ.");
                    }

                    foreach (XmlNode line in piece.SelectNodes("./*[local-name()='LigneDePiece']/*[local-name()='BlocLignePiece']/*[local-name()='InfoLignePce']"))
                    {
                        XmlNode ht = Child(line, "MtHT");
                        XmlNode tva = Child(line, "MtTVA");
                        if (ht != null) sumHt += decimal.Parse(V(ht), culture);
                        if (tva != null) sumTva += decimal.Parse(V(tva), culture);
                    }
                }

                decimal boardHt = decimal.Parse(V(Child(block, "MtBordHT")), culture);
                if (Math.Abs(sumHt - boardHt) > 0.01m) errors.Add("Somme des lignes HT (" + sumHt.ToString(culture) + ") differente du total HT du bordereau (" + boardHt.ToString(culture) + ").");
                XmlNode boardTvaNode = Child(block, "MtBordTVA");
                if (sumTva > 0 && boardTvaNode == null) errors.Add("Des lignes comportent de la TVA, mais MtBordTVA est absent.");
                if (boardTvaNode != null)
                {
                    decimal boardTva = decimal.Parse(V(boardTvaNode), culture);
                    if (Math.Abs(sumTva - boardTva) > 0.01m) errors.Add("Somme des lignes TVA (" + sumTva.ToString(culture) + ") differente du total TVA du bordereau (" + boardTva.ToString(culture) + ").");
                }
            }
        }

        static string ToJson(List<string> errors, string schemaVersion, string warning)
        {
            StringBuilder json = new StringBuilder();
            json.Append("{\"ok\":").Append(errors.Count == 0 ? "true" : "false").Append(",\"errors\":[");
            for (int index = 0; index < errors.Count; index++)
            {
                if (index > 0) json.Append(',');
                json.Append('"');
                foreach (char c in errors[index])
                {
                    if (c == '"') json.Append("\\\"");
                    else if (c == '\\') json.Append("\\\\");
                    else if (c < ' ') json.Append(' ');
                    else json.Append(c);
                }
                json.Append('"');
            }
            return json.Append("],\"schemaVersion\":").Append(JsonText(schemaVersion))
                .Append(",\"warning\":").Append(JsonText(warning)).Append("}").ToString();
        }
    }
}
