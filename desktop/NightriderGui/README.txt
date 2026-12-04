Starry Nightrider — 桌面版说明
================================

【怎么玩】
双击 `StarryNightrider.exe`，会打开一个独立的游戏窗口，不会跳浏览器。
`Nightrider.exe` 是本地服务端，必须和 `StarryNightrider.exe` 放在同一个文件夹里，不要单独删掉。

【第一次运行】
Windows 可能弹出 SmartScreen：“Windows 已保护你的电脑”。
点“更多信息 → 仍要运行”即可。程序没有数字签名，这是正常提示。
如果防火墙询问，请允许“专用网络”，否则同一 Wi-Fi 下的手机/电脑连不进来。

【语言】
默认简体中文。
· 画廊右上角：简体中文 / 繁體中文 / English
· 游戏内右下角：简 / 繁 / EN
选择会记住；也可以用网址参数 `?lang=zh-CN`、`?lang=zh-TW`、`?lang=en` 强制指定。

【联机】
同一 Wi-Fi 下，点“和朋友一起骑”，用手机扫码或另一台电脑打开面板上的地址。
星星榜保存在服务端旁边的 `data\leaderboard.json`；删掉这个文件就是清榜。
默认端口 8070，被占用会自动往后找。

【系统要求】
Windows 10 / 11 64 位。
需要 WebView2 Runtime（Windows 10/11 通常已经自带；若窗口空白，安装微软的 WebView2 Runtime 即可）。
需要 .NET Framework 4.8（Windows 10/11 通常已自带）。

【日志】
`%LOCALAPPDATA%\StarryNightrider\server.log`
`%LOCALAPPDATA%\StarryNightrider\webview.log`
出问题时把这两个文件发回来即可。

【调试】
游戏里按 F2，或网址后加 `?debug`，可查看服务器下发的数据、消息大小和 ping。
