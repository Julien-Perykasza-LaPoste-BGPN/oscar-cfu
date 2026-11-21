using System;
using System.Collections.Generic;
using System.Diagnostics;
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
    static class Program
    {
        const int Port = 47831;
        const string PesNamespace = "http://www.minefi.gouv.fr/cp/helios/pes_v2/Rev0/aller";
        static readonly string BaseDir = AppDomain.CurrentDomain.BaseDirectory;
        static readonly string Url = "http://127.0.0.1:" + Port + "/";
        static DateTime lastPing = DateTime.UtcNow;
        static bool pinged;
        static XmlSchemaSet schemas;
        static bool schemasLoaded;
        static readonly object schemaLock = new object();

        [STAThread]
        static int Main()
        {
            HttpListener listener = new HttpListener();
            listener.Prefixes.Add(Url);
            try
            {
                listener.Start();
            }
            catch (HttpListenerException)
            {
                // Une autre instance d'OSCAR tourne deja : on rouvre simplement une fenetre.
                OpenWindow();
                if (maximizer != null) maximizer.Join();
                return 0;
            }

            Thread server = new Thread(delegate() { Serve(listener); });
            server.IsBackground = true;
            server.Start();

            Process window = OpenWindow();
            DateTime started = DateTime.UtcNow;
            while (true)
            {
                Thread.Sleep(1000);
                double silence = (DateTime.UtcNow - lastPing).TotalSeconds;
                bool windowClosed = window != null && window.HasExited;
                if (pinged && windowClosed && silence > 15) break;
                if (pinged && silence > 180) break;
                if (!pinged && (DateTime.UtcNow - started).TotalSeconds > 90) break;
            }
            listener.Stop();
            return 0;
        }

        [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int command);
        delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        static Thread maximizer;

        // Edge ignore --start-maximized quand le profil memorise deja une taille : on maximise donc la fenetre une fois ouverte.
        static void MaximizeWindowWhenReady()
        {
            maximizer = new Thread(delegate()
            {
                for (int attempt = 0; attempt < 40; attempt++)
                {
                    Thread.Sleep(500);
                    bool found = false;
                    EnumWindows(delegate(IntPtr handle, IntPtr lParam)
                    {
                        StringBuilder title = new StringBuilder(256);
                        GetWindowText(handle, title, title.Capacity);
                        if (IsWindowVisible(handle) && title.ToString().StartsWith("OSCAR v1", StringComparison.Ordinal))
                        {
                            ShowWindow(handle, 3);
                            found = true;
                        }
                        return true;
                    }, IntPtr.Zero);
                    if (found) return;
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
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe")
            };
            foreach (string browser in candidates)
            {
                if (!File.Exists(browser)) continue;
                // Profil dedie a cote de l'exe : les donnees (factures, mandats, fournisseurs, identifiants Helios) restent dans le dossier portable.
                string profile = Path.Combine(BaseDir, "OSCAR_donnees");
                string args = "--app=" + Url + " --user-data-dir=\"" + profile + "\" --no-first-run --no-default-browser-check --start-maximized --window-size=1320,900";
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
                ThreadPool.QueueUserWorkItem(delegate { Handle(context); });
            }
        }

        static void Handle(HttpListenerContext context)
        {
            try
            {
                string host = context.Request.Headers["Host"] ?? "";
                if (host != "127.0.0.1:" + Port)
                {
                    Send(context, 403, "text/plain", "Interdit");
                    return;
                }
                string path = context.Request.Url.AbsolutePath;
                if (path == "/api/ping")
                {
                    pinged = true;
                    lastPing = DateTime.UtcNow;
                    Send(context, 204, "text/plain", "");
                }
                else if (path == "/api/valider" && context.Request.HttpMethod == "POST")
                {
                    string xml;
                    using (StreamReader reader = new StreamReader(context.Request.InputStream, Encoding.UTF8)) xml = reader.ReadToEnd();
                    pinged = true;
                    lastPing = DateTime.UtcNow;
                    XmlSchemaSet set = GetSchemas();
                    if (set == null) Send(context, 503, "text/plain", "Schemas PES introuvables");
                    else Send(context, 200, "application/json", Validate(xml, set));
                }
                else if (path == "/" || path == "/index.html")
                {
                    using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("index.html"))
                    using (StreamReader reader = new StreamReader(resource, Encoding.UTF8))
                        Send(context, 200, "text/html", reader.ReadToEnd());
                }
                else if (path == "/cfu.js" || path == "/cfu-schema.js")
                {
                    using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(path.Substring(1)))
                    using (StreamReader reader = new StreamReader(resource, Encoding.UTF8))
                        Send(context, 200, "application/javascript", reader.ReadToEnd());
                }
                else if (path.StartsWith("/carte/", StringComparison.Ordinal)) ServeMapFile(context, path);
                else Send(context, 404, "text/plain", "Introuvable");
            }
            catch (Exception)
            {
                try { Send(context, 500, "text/plain", "Erreur interne"); } catch (Exception) { }
            }
        }

        static void ServeMapFile(HttpListenerContext context, string urlPath)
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
            byte[] data = File.ReadAllBytes(file);
            context.Response.StatusCode = 200;
            context.Response.ContentType = type;
            context.Response.Headers["Cache-Control"] = "max-age=86400";
            context.Response.ContentLength64 = data.Length;
            context.Response.OutputStream.Write(data, 0, data.Length);
            context.Response.OutputStream.Close();
        }

        static void Send(HttpListenerContext context, int status, string contentType, string body)
        {
            byte[] data = Encoding.UTF8.GetBytes(body);
            context.Response.StatusCode = status;
            context.Response.ContentType = contentType + "; charset=utf-8";
            context.Response.Headers["Cache-Control"] = "no-store";
            context.Response.ContentLength64 = data.Length;
            if (data.Length > 0) context.Response.OutputStream.Write(data, 0, data.Length);
            context.Response.OutputStream.Close();
        }

        static XmlSchemaSet GetSchemas()
        {
            lock (schemaLock)
            {
                if (schemasLoaded) return schemas;
                schemasLoaded = true;
                string path = Path.Combine(BaseDir, @"schema_pes_5_30\PES_V2\Rev0\PES_Aller.xsd");
                if (!File.Exists(path)) return null;
                XmlSchemaSet set = new XmlSchemaSet();
                set.XmlResolver = new XmlUrlResolver();
                set.Add(PesNamespace, path);
                set.Compile();
                schemas = set;
                return schemas;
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
            return ToJson(errors);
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

        static string ToJson(List<string> errors)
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
            return json.Append("]}").ToString();
        }
    }
}
