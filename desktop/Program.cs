using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Runtime.CompilerServices;
using System.Net;

[assembly: AssemblyTitle(Chuanma.Program.Title)]
[assembly: AssemblyProduct(Chuanma.Program.Title)]
[assembly: AssemblyVersion("3.4.0.0")]
[assembly: AssemblyFileVersion("3.4.0.0")]

namespace Chuanma {
    internal static class Program {
        public const string Title = "棋牌小馆";
        internal const string Edition = "full";
        internal static bool SelfTest;
        internal static string Root;
        internal static string LoaderFolder;
        internal static byte[] Resource(string name) {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using (var ms = new MemoryStream()) {
                if (stream == null) throw new FileNotFoundException(name);
                stream.CopyTo(ms);
                return ms.ToArray();
            }
        }
        [STAThread]
        static int Main(string[] args) {
            SelfTest = args.Length == 1 && args[0] == "--self-test";
            Root = SelfTest ? Path.GetFullPath(".cache/desktop-test-" + Edition) :
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ChuanmaClub");
            try {
                // csc.exe on .NET Framework defaults to SSL 3/TLS 1.0 for bare executables.
                // Keep platform certificate and hostname verification enabled.
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                ServicePointManager.Expect100Continue = false;
                Directory.CreateDirectory(Root);
                AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs e) {
                    string name = new AssemblyName(e.Name).Name;
                    if (name == "Microsoft.Web.WebView2.Core" || name == "Microsoft.Web.WebView2.WinForms")
                        return Assembly.Load(Resource(name + ".dll"));
                    return null;
                };
                byte[] loader = Resource("WebView2Loader.dll");
                using (var sha = SHA256.Create()) {
                    var key = BitConverter.ToString(sha.ComputeHash(loader), 0, 8).Replace("-", "");
                    LoaderFolder = Path.Combine(Root, "runtime-" + key);
                }
                Directory.CreateDirectory(LoaderFolder);
                string file = Path.Combine(LoaderFolder, "WebView2Loader.dll");
                if (!File.Exists(file) || !File.ReadAllBytes(file).SequenceEqual(loader)) File.WriteAllBytes(file, loader);
                return Run();
            } catch (Exception ex) {
                Error(ex);
                return 1;
            }
        }
        [MethodImpl(MethodImplOptions.NoInlining)]
        static int Run() {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var form = new GameWindow()) {
                Application.Run(form);
                return form.ExitCode;
            }
        }
        internal static void Error(Exception ex) {
            if (SelfTest) {
                File.WriteAllText(Path.Combine(Root, "failure.txt"), ex.ToString(), Encoding.UTF8);
                return;
            }
            MessageBox.Show("牌桌初始化失败，请确认已安装 Microsoft Edge WebView2 运行时。\n\n" + ex.Message,
                Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
