using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace NightriderGui;

internal static class Program
{
    private const int PreferredPort = 8070;
    private static Process? _serverProcess;
    private static StreamWriter? _serverLog;
    // 这一扇窗是不是“房主”：自己起的服务、或者接管了本机已有的服务，关窗时由它把服务关掉。
    // --no-server 的窗口（多开测试里的客机）不碰服务，关掉自己就行。
    private static bool _ownsServer;
    private static int _serverPort = PreferredPort;
    // 服务真正落在哪个端口：服务启动时会在 stdout 打一行 NIGHTRIDER_PORT=<n>。
    // 默认端口被别的应用占了时它会顺延（甚至由系统分配），GUI 必须听它报的，不能自己猜。
    private static int _reportedPort;

    /// <summary>
    /// 命令行参数。平时双击运行不需要任何参数；联机测试时用它把窗口摆成互不遮挡的网格。
    ///   --port <n>        连接/启动哪个端口的服务（默认 8070）
    ///   --no-server       不自己起服务，必须已经有一个服务在跑（多窗口测试用）
    ///   --tile <i>/<n>    把窗口摆进 n 宫格（n=2/4/6/8/9），i 从 1 开始
    ///   --x --y --w --h   直接指定窗口外框（屏幕坐标）
    ///   --profile <dir>   指定 WebView2 用户目录（多开时各用各的，互不抢锁）
    ///   --label <text>    窗口标题后缀，方便分清是哪个窗口
    ///   --debug-port <n>  WebView2 远程调试端口（等同环境变量 NIGHTRIDER_WEBVIEW_DEBUG_PORT）
    /// </summary>
    private sealed class Options
    {
        public int Port = PreferredPort;
        public bool StrictPort;
        public bool NoServer;
        public bool HasRect;
        public Rectangle Rect;
        public int MinW = 1000;
        public int MinH = 600;
        public string? Profile;
        public string? Label;
        public int? DebugPort;

        public static Options Parse(string[] args)
        {
            var o = new Options();
            int x = 0, y = 0, w = 0, h = 0, got = 0;
            for (int i = 0; i < args.Length; i++)
            {
                var a = args[i];
                string Next() => i + 1 < args.Length ? args[++i] : "";
                switch (a)
                {
                    case "--port":
                        if (int.TryParse(Next(), out var p) && p > 0) { o.Port = p; o.StrictPort = true; }
                        break;
                    case "--no-server":
                        o.NoServer = true;
                        break;
                    case "--x":
                        if (int.TryParse(Next(), out var vx)) { x = vx; got |= 1; }
                        break;
                    case "--y":
                        if (int.TryParse(Next(), out var vy)) { y = vy; got |= 2; }
                        break;
                    case "--w":
                        if (int.TryParse(Next(), out var vw)) { w = vw; got |= 4; }
                        break;
                    case "--h":
                        if (int.TryParse(Next(), out var vh)) { h = vh; got |= 8; }
                        break;
                    case "--tile":
                        Tile(Next(), o);
                        break;
                    case "--profile":
                        var dir = Next();
                        if (!string.IsNullOrWhiteSpace(dir)) o.Profile = dir;
                        break;
                    case "--label":
                        o.Label = Next();
                        break;
                    case "--debug-port":
                        if (int.TryParse(Next(), out var dp) && dp > 0) o.DebugPort = dp;
                        break;
                }
            }
            if (got == 15 && w >= 320 && h >= 240)
            {
                o.HasRect = true;
                o.Rect = new Rectangle(x, y, w, h);
            }
            // 指定了位置/尺寸就不再受 1000×600 的最小尺寸限制，否则四宫格会被撑大互相遮挡。
            if (o.HasRect)
            {
                o.MinW = 480;
                o.MinH = 360;
            }
            return o;
        }

        private static void Tile(string spec, Options o)
        {
            var parts = spec.Split('/');
            if (parts.Length != 2) return;
            if (!int.TryParse(parts[0], out var index) || !int.TryParse(parts[1], out var count)) return;
            if (index < 1 || count < 1 || index > count || count > 16) return;
            var area = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1280, 720);
            var cols = count == 2 ? 2 : (int)Math.Ceiling(Math.Sqrt(count));
            var rows = (int)Math.Ceiling(count / (double)cols);
            var cw = area.Width / cols;
            var ch = area.Height / rows;
            var col = (index - 1) % cols;
            var row = (index - 1) / cols;
            o.HasRect = true;
            o.Rect = new Rectangle(area.X + col * cw, area.Y + row * ch, cw, ch);
        }
    }

    [STAThread]
    private static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        var opt = Options.Parse(args);
        int port = opt.Port;

        if (opt.NoServer)
        {
            // 多窗口测试：服务由脚本统一起好，窗口只负责连，绝不各起一台（会分成两个世界）。
            // 没显式 --port 时先问 port.txt：服务被挤到别的端口也能自己找上去，
            // 不用人工同步端口号。
            if (!opt.StrictPort)
            {
                var hint = ReadPortHint();
                if (hint > 0 && IsNightriderServer(hint)) port = hint;
            }
            if (!IsNightriderServer(port))
            {
                var hint = ReadPortHint();
                if (hint > 0 && hint != port && IsNightriderServer(hint)) port = hint;
            }
            if (!IsNightriderServer(port))
            {
                MessageBox.Show(
                    $"端口 {port} 上没有正在运行的游戏服务。\n\n" +
                    $"先运行：Nightrider.exe --serve --no-open --port {port}\n" +
                    "或者去掉 --no-server 让窗口自己起服务。",
                    "Starry Nightrider",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }
        }
        else
        {
            var serverPath = FindServer();
            if (serverPath is null)
            {
                MessageBox.Show(
                    "找不到 Nightrider.exe。请把 Nightrider.exe 和本程序放在同一个文件夹里。",
                    "Starry Nightrider",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }

            if (!IsNightriderServer(port))
            {
                // 指定了 --port 就严格用它；没指定时端口被别的程序占着才退而求其次。
                var target = port;
                if (!opt.StrictPort && !IsPortFree(port)) target = FreePort();
                if (!IsPortFree(target))
                {
                    MessageBox.Show(
                        $"端口 {target} 已被其他程序占用。",
                        "Starry Nightrider",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }
                if (!StartServer(serverPath, target))
                {
                    MessageBox.Show(
                        $"游戏服务没有启动。\n\n日志：{LogPath()}",
                        "Starry Nightrider",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }
                if (!WaitForServer(target, 20_000))
                {
                    MessageBox.Show(
                        $"游戏服务启动超时。\n\n日志：{LogPath()}",
                        "Starry Nightrider",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    StopServer();
                    return;
                }
                // 服务可能没落在我们要的端口上（那一瞬间被抢、或系统分配）。
                // 以它自己报的端口为准，端口文件作兜底。
                port = target;
                if (_reportedPort > 0 && _reportedPort != target && IsNightriderServer(_reportedPort))
                    port = _reportedPort;
                else
                {
                    var hint = ReadPortHint();
                    if (hint > 0 && hint != target && IsNightriderServer(hint)) port = hint;
                }
            }
            // 走到这里，服务要么是这扇窗刚起的，要么是本机已有的：都算它当房主，
            // 关窗就把服务一起带走（客机窗口用 --no-server，不会碰这里）。
            _ownsServer = true;
            _serverPort = port;
        }

        // WebView2 locks its browser profile folder to one process. A second copy of the game
        // must use its own profile, otherwise it fails with 0x8007139F before the window opens.
        Mutex? uiMutex = null;
        bool firstWindow = true;
        try
        {
            string userData;
            if (!string.IsNullOrWhiteSpace(opt.Profile))
            {
                userData = Path.GetFullPath(opt.Profile);
            }
            else
            {
                uiMutex = new Mutex(true, "StarryNightrider.Ui", out firstWindow);
                userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "StarryNightrider",
                    firstWindow ? "WebView2" : $"WebView2-{Process.GetCurrentProcess().Id}");
            }
            try
            {
                RunWindow($"http://127.0.0.1:{port}/", userData, opt, port);
            }
            finally
            {
                StopServer();
            }
        }
        finally
        {
            if (uiMutex is not null)
            {
                if (firstWindow)
                {
                    uiMutex.ReleaseMutex();
                }
                uiMutex.Dispose();
            }
        }
    }

    private static void RunWindow(string url, string userData, Options opt, int port)
    {
        Directory.CreateDirectory(userData);
        using var form = new Form
        {
            Text = string.IsNullOrWhiteSpace(opt.Label) ? "星夜骑手" : $"星夜骑手 — {opt.Label}",
            StartPosition = opt.HasRect ? FormStartPosition.Manual : FormStartPosition.CenterScreen,
            ClientSize = new Size(1440, 900),
            MinimumSize = new Size(opt.MinW, opt.MinH),
            BackColor = Color.FromArgb(6, 9, 40),
        };
        if (opt.HasRect) form.Bounds = opt.Rect;

        var webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(6, 9, 40),
        };
        form.Controls.Add(webView);

        // 显示模式：窗口 / 全屏 / 无边框全屏。由网页里的设置面板发消息过来。
        var normalBounds = form.Bounds;
        var displayMode = "window";
        void ApplyDisplay(string mode)
        {
            if (form.IsDisposed) return;
            if (displayMode == "window" && form.WindowState == FormWindowState.Normal)
            {
                normalBounds = form.Bounds;
            }
            displayMode = mode;
            switch (mode)
            {
                case "fullscreen":
                    form.TopMost = false;
                    form.WindowState = FormWindowState.Normal;
                    form.FormBorderStyle = FormBorderStyle.None;
                    form.WindowState = FormWindowState.Maximized;
                    break;
                case "borderless":
                    form.TopMost = true;
                    form.WindowState = FormWindowState.Normal;
                    form.FormBorderStyle = FormBorderStyle.None;
                    form.Bounds = Screen.FromControl(form).Bounds;
                    break;
                default:
                    form.TopMost = false;
                    form.FormBorderStyle = FormBorderStyle.Sizable;
                    form.WindowState = FormWindowState.Normal;
                    form.Bounds = normalBounds;
                    break;
            }
            form.BeginInvoke(new Action(KickWebView));
        }

        // WebView2 在窗口尺寸变化后偶尔会保留旧 swap-chain，3D 画布整片黑；这里把
        // 控件尺寸做一次小幅收缩/恢复，并延迟再来一次，强制合成器按最终尺寸重建。
        void NudgeWebView()
        {
            if (form.IsDisposed || webView.IsDisposed) return;
            var b = webView.Bounds;
            if (b.Width < 4 || b.Height < 4) return;
            webView.Bounds = new Rectangle(b.X, b.Y, b.Width - 2, b.Height - 2);
            webView.Bounds = b;
            webView.Invalidate();
        }
        void KickWebView()
        {
            NudgeWebView();
            var again = new System.Windows.Forms.Timer { Interval = 320 };
            again.Tick += (_, _) =>
            {
                again.Stop();
                again.Dispose();
                if (!form.IsDisposed) NudgeWebView();
            };
            again.Start();
        }

        form.ResizeEnd += (_, _) =>
        {
            if (!form.IsDisposed)
            {
                form.BeginInvoke(new Action(KickWebView));
            }
        };

        form.KeyPreview = true;
        form.KeyDown += (_, e) =>
        {
            // 全屏 / 无边框时，第一次 Esc 回到窗口模式；再按一次才由网页处理（回画廊）。
            if (e.KeyCode == Keys.Escape && displayMode != "window")
            {
                ApplyDisplay("window");
                e.SuppressKeyPress = true;
            }
        };

        form.Shown += async (_, _) =>
        {
            try
            {
                EnsureWebView2Loader();
                var debugPort = opt.DebugPort?.ToString(CultureInfo.InvariantCulture)
                    ?? Environment.GetEnvironmentVariable("NIGHTRIDER_WEBVIEW_DEBUG_PORT");
                // 并排双窗口测试时，Windows 会把非前台窗口标记为 occluded，WebView2 随之
                // 降帧甚至暂停 rAF；被降帧的那个骑手看起来“停在原地”，两边就会越骑越远。
                // 这里关掉浏览器层的后台/遮挡节流，让两个窗口都按真实帧率跑。
                var args =
                    "--disable-background-timer-throttling " +
                    "--disable-backgrounding-occluded-windows " +
                    "--disable-renderer-backgrounding " +
                    // 每帧都有几 MB 的临时对象（草丛/地块/小地图），默认 16 MB 的
                    // young generation 十几次分配就满一次，scavenge + major GC 会让
                    // 整帧停 50~100 ms——这在游戏里就是"一卡一卡、过会儿又好"。
                    // 把新生代放大到 32 MB，同样的垃圾量下 GC 次数直接砍掉一大截。
                    "--js-flags=--max-semi-space-size=32 " +
                    "--disable-features=CalculateNativeWinOcclusion";
                if (!string.IsNullOrWhiteSpace(debugPort))
                {
                    args += $" --remote-debugging-port={debugPort}";
                }
                var options = new CoreWebView2EnvironmentOptions
                {
                    AdditionalBrowserArguments = args,
                };
                var env = await CoreWebView2Environment.CreateAsync(null, userData, options);
                await webView.EnsureCoreWebView2Async(env);
                var core = webView.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.WebMessageReceived += (_, e) =>
                {
                    try
                    {
                        var msg = e.TryGetWebMessageAsString();
                        if (msg.StartsWith("nr:display:", StringComparison.Ordinal))
                        {
                            var mode = msg.Substring("nr:display:".Length);
                            if (mode is "window" or "fullscreen" or "borderless")
                            {
                                form.BeginInvoke(new Action(() => ApplyDisplay(mode)));
                            }
                        }
                        // 主菜单的「退出」：关窗口。窗口一关，房主那台服务器也跟着走
                        // （和多台真机一样，主机没了这局就没了）。
                        else if (msg == "nr:quit")
                        {
                            form.BeginInvoke(new Action(() => form.Close()));
                        }
                    }
                    catch (Exception ex)
                    {
                        WebLog("web message failed: " + ex.Message);
                    }
                };
                core.DocumentTitleChanged += (_, _) =>
                {
                    var title = core.DocumentTitle;
                    if (string.IsNullOrWhiteSpace(title)) return;
                    form.Text = string.IsNullOrWhiteSpace(opt.Label) ? title : $"{title} — {opt.Label}";
                };
                core.NavigationCompleted += (_, e) =>
                    WebLog($"navigation completed success={e.IsSuccess} status={e.WebErrorStatus} url={core.Source}");
                core.ProcessFailed += (_, e) =>
                    WebLog($"webview process failed: {e.ProcessFailedKind}");
                core.Navigate(url);
                WebLog("navigate " + url);
                form.BeginInvoke(new Action(NudgeWebView));

                // 心跳：窗口还开着，就每 3 秒告诉服务一声。窗口被强杀/崩溃、来不及走
                // /api/shutdown 时，服务 10 秒没收到心跳会自己退出，不会留个幽灵服务器占着房间。
                var beat = new System.Windows.Forms.Timer { Interval = 3000 };
                beat.Tick += (_, _) =>
                {
                    if (form.IsDisposed) { beat.Stop(); return; }
                    ThreadPool.QueueUserWorkItem(_ => PingHost(port));
                };
                form.FormClosed += (_, _) => { beat.Stop(); beat.Dispose(); };
                beat.Start();
            }
            catch (Exception ex)
            {
                WebLog("init failed: " + ex);
                var diag = DescribeRuntime();
                WebLog("init failed / " + diag + " / " + ex);
                MessageBox.Show(
                    $"无法创建游戏窗口。\n\n{ex.Message}\n\n{diag}\n\n" +
                    "0x8007000B（格式不正确的程序）通常是 WebView2 运行时位数和程序对不上：\n" +
                    "装的是 x86 运行时，程序却是 64 位（或反过来）。\n" +
                    "到这里下对应位数的 Evergreen 运行时装上即可：\n" +
                    "https://developer.microsoft.com/microsoft-edge/webview2/",
                    "Starry Nightrider",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                form.Close();
            }
        };

        Application.Run(form);
    }

    private static string? FindServer()
    {
        var fromEnv = Environment.GetEnvironmentVariable("NIGHTRIDER_SERVER");
        if (!string.IsNullOrWhiteSpace(fromEnv) && File.Exists(fromEnv)) return Path.GetFullPath(fromEnv);

        var baseDir = AppContext.BaseDirectory;
        var candidates = new[]
        {
            Path.Combine(baseDir, "Nightrider.exe"),
            Path.Combine(baseDir, "..", "Nightrider.exe"),
            Path.Combine(baseDir, "..", "..", "..", "..", "..", "dist", "Nightrider.exe"),
            Path.Combine(baseDir, "..", "..", "..", "..", "dist", "Nightrider.exe"),
        };
        foreach (var candidate in candidates)
        {
            var full = Path.GetFullPath(candidate);
            if (File.Exists(full)) return full;
        }
        return null;
    }

    private static bool StartServer(string serverPath, int port)
    {
        try
        {
            var workDir = Path.GetDirectoryName(serverPath) ?? AppContext.BaseDirectory;
            var psi = new ProcessStartInfo
            {
                FileName = serverPath,
                Arguments = $"--serve --no-open --host 0.0.0.0 --port {port} --exit-when-idle 10",
                WorkingDirectory = workDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = System.Text.Encoding.UTF8,
                StandardErrorEncoding = System.Text.Encoding.UTF8,
            };
            _serverProcess = Process.Start(psi);
            if (_serverProcess is null) return false;

            Directory.CreateDirectory(Path.GetDirectoryName(LogPath())!);
            _serverLog = new StreamWriter(LogPath(), append: false, System.Text.Encoding.UTF8) { AutoFlush = true };
            _serverProcess.OutputDataReceived += (_, e) =>
            {
                if (e.Data is null) return;
                // NIGHTRIDER_PORT=8073 是服务和 GUI 之间的约定：真实端口只有服务自己知道。
                if (e.Data.StartsWith("NIGHTRIDER_PORT=", StringComparison.Ordinal))
                {
                    if (int.TryParse(e.Data.Substring("NIGHTRIDER_PORT=".Length).Trim(), out var p) && p > 0)
                        _reportedPort = p;
                }
                _serverLog?.WriteLine(e.Data);
            };
            _serverProcess.ErrorDataReceived += (_, e) =>
            {
                if (e.Data is not null) _serverLog?.WriteLine("ERR " + e.Data);
            };
            _serverProcess.BeginOutputReadLine();
            _serverProcess.BeginErrorReadLine();
            return true;
        }
        catch (Exception ex)
        {
            try { _serverLog?.WriteLine("spawn failed: " + ex); } catch { }
            return false;
        }
    }

    private static bool WaitForServer(int port, int timeoutMs)
    {
        var watch = Stopwatch.StartNew();
        while (watch.ElapsedMilliseconds < timeoutMs)
        {
            if (_serverProcess is { HasExited: true }) return false;
            if (IsPortOpen(port)) return true;
            Thread.Sleep(250);
        }
        return false;
    }

    private static bool IsNightriderServer(int port)
    {
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromMilliseconds(900) };
            var response = client.GetAsync($"http://127.0.0.1:{port}/api/health").GetAwaiter().GetResult();
            return response.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private static bool IsPortFree(int port)
    {
        try
        {
            var listener = new TcpListener(IPAddress.Loopback, port);
            listener.Start();
            listener.Stop();
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static bool IsPortOpen(int port)
    {
        try
        {
            using var client = new TcpClient();
            var task = client.ConnectAsync(IPAddress.Loopback, port);
            return task.Wait(600) && client.Connected;
        }
        catch
        {
            return false;
        }
    }

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    /// <summary>服务启动后会把真实端口写在这里，多窗口/多进程靠它对齐端口。</summary>
    private static int ReadPortHint()
    {
        try
        {
            var file = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "StarryNightrider",
                "port.txt");
            if (!File.Exists(file)) return 0;
            return int.TryParse(File.ReadAllText(file).Trim(), out var p) && p > 0 ? p : 0;
        }
        catch
        {
            return 0;
        }
    }

    private static string LogPath() =>
        Path.Combine(            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "StarryNightrider",
            "server.log");


    /// <summary>
    /// WebView2 的本地加载器必须和进程位数一致，否则 P/Invoke 直接抛
    /// BadImageFormatException（HRESULT 0x8007000B，"试图加载格式不正确的程序"）。
    /// 老版本的发布包里根目录那份是 x86，拷到别的机器就炸——这里按当前进程位数
    /// 从 runtimes\win-*\native 里挑一份复制到 exe 旁边，根目录那份是错的也能救回来。
    /// </summary>
    private static void EnsureWebView2Loader()
    {
        try
        {
            var dir = AppDomain.CurrentDomain.BaseDirectory;
            var rid = Environment.Is64BitProcess
                ? (System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture ==
                   System.Runtime.InteropServices.Architecture.Arm64 ? "win-arm64" : "win-x64")
                : "win-x86";
            var src = Path.Combine(dir, "runtimes", rid, "native", "WebView2Loader.dll");
            var dst = Path.Combine(dir, "WebView2Loader.dll");
            var want = PeMachine(src);
            if (want == 0) { WebLog($"webview2 loader source missing: {src}"); return; }
            if (PeMachine(dst) == want) return;
            File.Copy(src, dst, true);
            WebLog($"webview2 loader replaced with {rid} (machine 0x{want:X4})");
        }
        catch (Exception ex)
        {
            WebLog("ensure loader failed: " + ex.Message);
        }
    }

    /// <summary>读 PE 头的 machine 字段：0x014C=x86，0x8664=x64，0xAA64=arm64；读不到返回 0。</summary>
    private static int PeMachine(string path)
    {
        try
        {
            if (!File.Exists(path)) return 0;
            using var fs = File.OpenRead(path);
            using var br = new BinaryReader(fs);
            fs.Seek(0x3C, SeekOrigin.Begin);
            var pe = br.ReadInt32();
            fs.Seek(pe + 4, SeekOrigin.Begin);
            return br.ReadUInt16();
        }
        catch { return 0; }
    }

    /// <summary>本机 WebView2 运行时到底装了哪个位数：看 EBWebView 下的子目录。</summary>
    private static string DescribeRuntime()
    {
        try
        {
            string? version = null;
            foreach (var hive in new[] { @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
                                         @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" })
            {
                using var key = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(hive);
                if (key?.GetValue("pv") is string pv && pv.Length > 0) { version = pv; break; }
            }
            var root = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                "Microsoft", "EdgeWebView", "Application");
            var archs = new List<string>();
            if (version != null)
            {
                var eb = Path.Combine(root, version, "EBWebView");
                foreach (var a in new[] { "x64", "x86", "arm64" })
                {
                    if (Directory.Exists(Path.Combine(eb, a))) archs.Add(a);
                }
            }
            var proc = Environment.Is64BitProcess
                ? (System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture ==
                   System.Runtime.InteropServices.Architecture.Arm64 ? "arm64" : "x64")
                : "x86";
            return $"系统 {(Environment.Is64BitOperatingSystem ? "64" : "32")} 位 / 本程序 {proc} 位"
                 + $" / WebView2 运行时 {version ?? "未检测到"}"
                 + $"，可用组件：{(archs.Count > 0 ? string.Join(",", archs) : "无")}";
        }
        catch (Exception ex) { return "运行时信息读取失败：" + ex.Message; }
    }

    private static void WebLog(string message)
    {
        try
        {
            var path = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "StarryNightrider",
                "webview.log");
            File.AppendAllText(path, DateTime.Now.ToString("s") + " " + message + Environment.NewLine);
        }
        catch { }
    }

    private static void StopServer()
    {
        try { _serverLog?.Flush(); } catch { }
        try { _serverLog?.Dispose(); } catch { }
        _serverLog = null;
        if (!_ownsServer) return;
        _ownsServer = false;
        // 先请服务自己收摊（落盘 → 断客机 → 退进程），比强杀干净：
        // 强杀会跳过存档器 250–400 ms 的去抖写盘。
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromMilliseconds(1500) };
            PostEmpty(client, $"http://127.0.0.1:{_serverPort}/api/shutdown");
        }
        catch { }
        if (_serverProcess is null) return;
        try
        {
            if (!_serverProcess.WaitForExit(2500))
            {
                _serverProcess.Kill();
                _serverProcess.WaitForExit(2000);
            }
        }
        catch { }
        _serverProcess = null;
    }

    /// <summary>主机窗口心跳：告诉服务“窗口还在”，别自己退。</summary>
    private static void PingHost(int port)
    {
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromMilliseconds(1500) };
            PostEmpty(client, $"http://127.0.0.1:{port}/api/host-ping");
        }
        catch { }
    }

    /// <summary>
    /// .NET Framework 的 HttpClient.PostAsync(uri, null) 会直接抛 ArgumentNullException，
    /// 心跳/关机请求因此曾经发不出去（服务收不到消息，超时后被强杀）。统一给个空 body。
    /// </summary>
    private static void PostEmpty(HttpClient client, string url)
    {
        using var body = new StringContent("");
        client.PostAsync(url, body).GetAwaiter().GetResult();
    }
}
