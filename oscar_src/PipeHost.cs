using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;

namespace Oscar
{
    // Mode sans port : quand aucun port local n'est utilisable (strategie de securite, HTTP.sys desactive...), OSCAR pilote Edge/Chrome par le
    // protocole DevTools sur des tuyaux anonymes herites (--remote-debugging-pipe) et repond lui-meme aux requetes http://127.0.0.1:<port>/
    // (Fetch.requestPaused / Fetch.fulfillRequest). Le navigateur ne se connecte jamais au reseau : aucun port n'est ouvert.
    static partial class Program
    {
        [StructLayout(LayoutKind.Sequential)]
        struct SecurityAttributes { public int Length; public IntPtr Descriptor; public int InheritHandle; }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct StartupInfo
        {
            public int cb; public string lpReserved; public string lpDesktop; public string lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct ProcessInformation { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

        [DllImport("kernel32.dll", SetLastError = true)]
        static extern bool CreatePipe(out IntPtr readPipe, out IntPtr writePipe, ref SecurityAttributes attributes, int size);
        [DllImport("kernel32.dll", SetLastError = true)]
        static extern bool SetHandleInformation(IntPtr handle, int mask, int flags);
        [DllImport("kernel32.dll", SetLastError = true)]
        static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        static extern bool CreateProcess(string application, StringBuilder commandLine, IntPtr processAttributes, IntPtr threadAttributes,
            bool inheritHandles, int flags, IntPtr environment, string directory, ref StartupInfo startup, out ProcessInformation process);

        static Mutex pipeInstance;
        static FileStream pipeOut;
        static readonly object pipeWriteLock = new object();
        static int pipeNextId;
        static readonly Dictionary<int, Dictionary<string, object>> pipeReplies = new Dictionary<int, Dictionary<string, object>>();
        static readonly JavaScriptSerializer pipeJson = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 64 };
        static string pipeSession = "";

        // Une seule instance par dossier : un second Edge sur le meme profil se rattacherait au premier et echapperait au tuyau.
        static bool PipeAcquireInstance()
        {
            bool created;
            string name = @"Local\OSCAR_" + Math.Abs(BaseDir.ToLowerInvariant().GetHashCode()).ToString();
            pipeInstance = new Mutex(true, name, out created);
            return created;
        }

        static void PipeFocusExisting()
        {
            EnumWindows(delegate(IntPtr handle, IntPtr lParam)
            {
                if (IsOscarWindow(handle))
                {
                    if (IsIconic(handle)) ShowWindow(handle, 9);
                    SetForegroundWindow(handle);
                }
                return true;
            }, IntPtr.Zero);
        }

        static string FindBrowser()
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Edge\Application\msedge.exe")
            };
            foreach (string browser in candidates) if (File.Exists(browser)) return browser;
            return null;
        }

        // Lance le navigateur en mode application et branche l'interception. Retourne le processus du navigateur, ou null (error renseigne).
        static Process PipeStart(out string error)
        {
            error = "";
            string browser = FindBrowser();
            if (browser == null) { error = "Edge ou Chrome est introuvable."; return null; }
            Port = CandidatePorts()[0];
            Url = "http://127.0.0.1:" + Port + "/";

            SecurityAttributes security = new SecurityAttributes();
            security.Length = Marshal.SizeOf(typeof(SecurityAttributes));
            security.InheritHandle = 1;
            IntPtr toBrowserRead, toBrowserWrite, fromBrowserRead, fromBrowserWrite;
            if (!CreatePipe(out toBrowserRead, out toBrowserWrite, ref security, 0) || !CreatePipe(out fromBrowserRead, out fromBrowserWrite, ref security, 0))
            {
                error = "Creation des tuyaux impossible : " + new Win32Exception(Marshal.GetLastWin32Error()).Message;
                return null;
            }
            SetHandleInformation(toBrowserWrite, 1, 0);
            SetHandleInformation(fromBrowserRead, 1, 0);

            string profile = Path.Combine(BaseDir, "OSCAR_donnees");
            StringBuilder command = new StringBuilder();
            command.Append("\"" + browser + "\" --app=about:blank --user-data-dir=\"" + profile + "\" --no-first-run --no-default-browser-check --start-maximized");
            command.Append(" --remote-debugging-pipe --remote-debugging-io-pipes=" + toBrowserRead.ToInt64() + "," + fromBrowserWrite.ToInt64());
            StartupInfo startup = new StartupInfo();
            startup.cb = Marshal.SizeOf(typeof(StartupInfo));
            ProcessInformation info;
            bool started = CreateProcess(null, command, IntPtr.Zero, IntPtr.Zero, true, 0, IntPtr.Zero, null, ref startup, out info);
            int startError = Marshal.GetLastWin32Error();
            CloseHandle(toBrowserRead);
            CloseHandle(fromBrowserWrite);
            if (!started)
            {
                CloseHandle(toBrowserWrite);
                CloseHandle(fromBrowserRead);
                error = "Lancement du navigateur impossible : " + new Win32Exception(startError).Message;
                return null;
            }
            CloseHandle(info.hThread);
            CloseHandle(info.hProcess);
            Process process = Process.GetProcessById(info.dwProcessId);

            pipeOut = new FileStream(new SafeFileHandle(toBrowserWrite, true), FileAccess.Write, 4096, false);
            FileStream pipeIn = new FileStream(new SafeFileHandle(fromBrowserRead, true), FileAccess.Read, 4096, false);
            Thread reader = new Thread(delegate() { PipeReadLoop(pipeIn); });
            reader.IsBackground = true;
            reader.Start();

            try
            {
                PipeAttach(process);
                MaximizeWindowWhenReady();
                return process;
            }
            catch (Exception ex)
            {
                error = ex.Message;
                try { process.Kill(); } catch (Exception) { }
                return null;
            }
        }

        static void PipeAttach(Process process)
        {
            string targetId = null;
            DateTime limit = DateTime.UtcNow.AddSeconds(25);
            while (targetId == null)
            {
                if (process.HasExited) throw new Exception("Le navigateur s'est ferme avant d'etre pilotable (profil deja utilise ?).");
                if (DateTime.UtcNow > limit) throw new Exception("Le navigateur n'a pas repondu sur le tuyau de pilotage.");
                Dictionary<string, object> reply = PipeCall("Target.getTargets", "{}", "", 3000);
                if (reply != null && reply.ContainsKey("result"))
                {
                    foreach (object item in (System.Collections.IEnumerable)((Dictionary<string, object>)reply["result"])["targetInfos"])
                    {
                        Dictionary<string, object> target = (Dictionary<string, object>)item;
                        if ((string)target["type"] == "page") { targetId = (string)target["targetId"]; break; }
                    }
                }
                if (targetId == null) Thread.Sleep(250);
            }
            Dictionary<string, object> attached = PipeCall("Target.attachToTarget", "{\"targetId\":" + JsonText(targetId) + ",\"flatten\":true}", "", 10000);
            if (attached == null || !attached.ContainsKey("result")) throw new Exception("Rattachement a la page impossible.");
            pipeSession = (string)((Dictionary<string, object>)attached["result"])["sessionId"];
            PipeCall("Network.enable", "{\"maxPostDataSize\":104857600}", pipeSession, 5000);
            Dictionary<string, object> enabled = PipeCall("Fetch.enable", "{\"patterns\":[{\"urlPattern\":" + JsonText(Url + "*") + ",\"requestStage\":\"Request\"}]}", pipeSession, 5000);
            if (enabled == null || enabled.ContainsKey("error")) throw new Exception("Activation de l'interception impossible.");
            Dictionary<string, object> navigated = PipeCall("Page.navigate", "{\"url\":" + JsonText(Url) + "}", pipeSession, 10000);
            if (navigated == null || navigated.ContainsKey("error")) throw new Exception("Ouverture de la page impossible.");
        }

        static void PipeSend(string json)
        {
            byte[] data = Encoding.UTF8.GetBytes(json);
            lock (pipeWriteLock)
            {
                pipeOut.Write(data, 0, data.Length);
                pipeOut.WriteByte(0);
                pipeOut.Flush();
            }
        }

        // Commande DevTools synchrone : attend la reponse portant le meme identifiant.
        static Dictionary<string, object> PipeCall(string method, string parameters, string session, int timeoutMs)
        {
            int id = Interlocked.Increment(ref pipeNextId);
            string message = "{\"id\":" + id + ",\"method\":" + JsonText(method) + ",\"params\":" + parameters + (session.Length > 0 ? ",\"sessionId\":" + JsonText(session) : "") + "}";
            lock (pipeReplies) pipeReplies[id] = null;
            try { PipeSend(message); }
            catch (Exception) { lock (pipeReplies) pipeReplies.Remove(id); return null; }
            DateTime limit = DateTime.UtcNow.AddMilliseconds(timeoutMs);
            lock (pipeReplies)
            {
                while (pipeReplies[id] == null)
                {
                    int left = (int)(limit - DateTime.UtcNow).TotalMilliseconds;
                    if (left <= 0) { pipeReplies.Remove(id); return null; }
                    Monitor.Wait(pipeReplies, left);
                }
                Dictionary<string, object> reply = pipeReplies[id];
                pipeReplies.Remove(id);
                return reply;
            }
        }

        static void PipeReadLoop(FileStream input)
        {
            MemoryStream message = new MemoryStream();
            byte[] buffer = new byte[65536];
            try
            {
                while (true)
                {
                    int read = input.Read(buffer, 0, buffer.Length);
                    if (read <= 0) return;
                    int start = 0;
                    for (int i = 0; i < read; i++)
                    {
                        if (buffer[i] != 0) continue;
                        message.Write(buffer, start, i - start);
                        start = i + 1;
                        string text = Encoding.UTF8.GetString(message.ToArray());
                        message.SetLength(0);
                        PipeDispatch(text);
                    }
                    message.Write(buffer, start, read - start);
                }
            }
            catch (Exception) { }
        }

        static void PipeDispatch(string text)
        {
            Dictionary<string, object> message;
            try { message = pipeJson.Deserialize<Dictionary<string, object>>(text); }
            catch (Exception) { return; }
            if (message.ContainsKey("id"))
            {
                lock (pipeReplies)
                {
                    int id = Convert.ToInt32(message["id"]);
                    if (pipeReplies.ContainsKey(id)) { pipeReplies[id] = message; Monitor.PulseAll(pipeReplies); }
                }
            }
            else if (message.ContainsKey("method") && (string)message["method"] == "Fetch.requestPaused")
            {
                Dictionary<string, object> parameters = (Dictionary<string, object>)message["params"];
                ThreadPool.QueueUserWorkItem(delegate { PipeServe(parameters); });
            }
        }

        static string HeaderValue(Dictionary<string, object> headers, string name)
        {
            foreach (KeyValuePair<string, object> header in headers)
                if (string.Equals(header.Key, name, StringComparison.OrdinalIgnoreCase)) return Convert.ToString(header.Value);
            return "";
        }

        static void PipeServe(Dictionary<string, object> parameters)
        {
            string requestId = (string)parameters["requestId"];
            Ctx ctx = new Ctx();
            try
            {
                Dictionary<string, object> request = (Dictionary<string, object>)parameters["request"];
                Uri uri = new Uri((string)request["url"]);
                ctx.Method = (string)request["method"];
                ctx.Host = uri.Authority;
                ctx.Path = uri.AbsolutePath;
                foreach (string pair in uri.Query.TrimStart('?').Split(new char[] { '&' }, StringSplitOptions.RemoveEmptyEntries))
                {
                    int equals = pair.IndexOf('=');
                    string key = Uri.UnescapeDataString((equals < 0 ? pair : pair.Substring(0, equals)).Replace('+', ' '));
                    ctx.Query[key] = equals < 0 ? "" : Uri.UnescapeDataString(pair.Substring(equals + 1).Replace('+', ' '));
                }
                if (request.ContainsKey("postData")) ctx.Body = Encoding.UTF8.GetBytes((string)request["postData"]);
                else if (request.ContainsKey("hasPostData") && (bool)request["hasPostData"] && parameters.ContainsKey("networkId"))
                {
                    Dictionary<string, object> reply = PipeCall("Network.getRequestPostData", "{\"requestId\":" + JsonText((string)parameters["networkId"]) + "}", pipeSession, 15000);
                    if (reply != null && reply.ContainsKey("result"))
                    {
                        Dictionary<string, object> result = (Dictionary<string, object>)reply["result"];
                        ctx.Body = (bool)(result.ContainsKey("base64Encoded") ? result["base64Encoded"] : false)
                            ? Convert.FromBase64String((string)result["postData"]) : Encoding.UTF8.GetBytes((string)result["postData"]);
                    }
                }
                Handle(ctx);
            }
            catch (Exception)
            {
                ctx.Status = 500;
                ctx.ContentType = "text/plain";
                ctx.Data = Encoding.UTF8.GetBytes("Erreur interne");
            }
            StringBuilder headers = new StringBuilder("[{\"name\":\"Content-Type\",\"value\":" + JsonText(ctx.ContentType) + "}");
            foreach (KeyValuePair<string, string> header in ctx.Headers) headers.Append(",{\"name\":" + JsonText(header.Key) + ",\"value\":" + JsonText(header.Value) + "}");
            headers.Append("]");
            string answer = "{\"requestId\":" + JsonText(requestId) + ",\"responseCode\":" + ctx.Status + ",\"responseHeaders\":" + headers +
                (ctx.Data.Length > 0 ? ",\"body\":\"" + Convert.ToBase64String(ctx.Data) + "\"" : "") + "}";
            try { PipeSend("{\"id\":" + Interlocked.Increment(ref pipeNextId) + ",\"method\":\"Fetch.fulfillRequest\",\"params\":" + answer + ",\"sessionId\":" + JsonText(pipeSession) + "}"); }
            catch (Exception) { }
        }
    }
}
