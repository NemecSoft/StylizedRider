/**
 * 三语界面：简体中文（默认）、繁体中文、英文。
 *
 * 做法：
 *   · 静态 HTML 用一张“英文原文 → 中文”的词典整体翻译；
 *   · 运行时由 MutationObserver 兜底，新弹出来的提示、面板、排行榜文案也会翻译；
 *   · 带数字的句子用 patterns 处理（例如 “top score 120”“server: 2/16 players”）；
 *   · 玩家名、聊天内容、成绩数字不翻译。
 *
 * 语言写在 localStorage 的 nightrider-lang；也可以用 ?lang=zh-CN / zh-TW / en 指定。
 */

const STORE = "nightrider-lang";
const LANGS = [
  { id: "zh-CN", short: "简", name: "简体中文" },
  { id: "zh-TW", short: "繁", name: "繁體中文" },
  { id: "en", short: "EN", name: "English" },
  { id: "nl", short: "NL", name: "Nederlands" },
];
const VALID = new Set(LANGS.map((l) => l.id));

let lang = "zh-CN";
let inited = false;

function norm(s) {
  return String(s ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function target(value, key) {
  if (lang === "nl") return NL[key] ?? key;
  return lang === "zh-TW" ? value.tw : value.cn;
}

/**
 * 英文原文（key）对应两种中文。英文本身直接用 key，所以不需要第三列。
 * 只放“界面文案”；地名、玩家名、聊天内容不在这里。
 */
const DICT = {
  "Starry Nightrider": { cn: "星夜骑手", tw: "星夜騎手" },
  "after Vincent van Gogh · The Starry Night, 1889": {
    cn: "致敬文森特·梵高 ·《星月夜》，1889",
    tw: "致敬文森·梵谷 ·《星夜》，1889",
  },
  "after Vincent van Gogh ·": { cn: "致敬文森特·梵高 ·", tw: "致敬文森·梵谷 ·" },
  ", 1889": { cn: "，1889", tw: "，1889" },
  "Step into the painting": { cn: "走进画里", tw: "走進畫裡" },
  "Solo ride": { cn: "单机玩", tw: "單機玩" },
  "Create room": { cn: "创建房间", tw: "建立房間" },
  "Join room": { cn: "加入房间", tw: "加入房間" },
  "LAN rooms": { cn: "局域网房间", tw: "區域網路房間" },
  "Join a room": { cn: "加入房间", tw: "加入房間" },
  "Rider colour": { cn: "骑手颜色", tw: "騎手顏色" },
  "Room code": { cn: "房间码", tw: "房間碼" },
  Room: { cn: "房间", tw: "房間" },
  "Copy room code": { cn: "复制房间码", tw: "複製房間碼" },
  Join: { cn: "加入", tw: "加入" },
  "Scan LAN again": { cn: "重新扫描局域网", tw: "重新掃描區域網路" },
  "Scanning the LAN…": { cn: "正在扫描局域网…", tw: "正在掃描區域網路…" },
  "Scanning the Wi‑Fi…": { cn: "正在扫描这片 Wi‑Fi…", tw: "正在掃描這片 Wi‑Fi…" },
  "Rooms found on this Wi-Fi.": { cn: "在这片 Wi-Fi 下找到了房间。", tw: "在這片 Wi-Fi 下找到了房間。" },
  "No rooms found on this Wi-Fi yet.": {
    cn: "这个 Wi‑Fi 下还没有房间。",
    tw: "這個 Wi‑Fi 下還沒有房間。",
  },
  "Local server is not running.": { cn: "本地服务器没有启动。", tw: "本機伺服器沒有啟動。" },
  "That room is full.": { cn: "这个房间满员了。", tw: "這個房間滿員了。" },
  "Free colours": { cn: "剩余颜色", tw: "剩餘顏色" },
  Select: { cn: "选择", tw: "選擇" },
  Full: { cn: "已满", tw: "已滿" },
  "Pick this colour": { cn: "选这个颜色", tw: "選這個顏色" },
  "Enter a room code to see which colours are still free.": {
    cn: "输入房间码后，这里只会列出该房间还没被占用的颜色。",
    tw: "輸入房間碼後，這裡只會列出該房間還沒被佔用的顏色。",
  },
  "{n} of {max} colours still free in this room.": {
    cn: "这个房间还剩 {n} 种颜色可选（共 16 种）。",
    tw: "這個房間還剩 {n} 種顏色可選（共 16 種）。",
  },
  "This server is full ({max}/{max}). Try another room.": {
    cn: "服务器已满（16/16 人），换一个房间吧。",
    tw: "伺服器已滿（16/16 人），換一個房間吧。",
  },
  "Enter the six-character room code.": {
    cn: "请输入 6 位房间码。",
    tw: "請輸入 6 位房間碼。",
  },
  "No room with that code.": { cn: "没有这个房间码。", tw: "沒有這個房間碼。" },
  "Room code copied": { cn: "房间码已复制", tw: "房間碼已複製" },
  "Star leaderboard": { cn: "星星排行榜", tw: "星星排行榜" },
  "Ride with friends": { cn: "和朋友一起骑", tw: "和朋友一起騎" },
  "Tonight's stars": { cn: "今晚的星星", tw: "今晚的星星" },
  delivered: { cn: "已送达", tw: "已送達" },
  "Collect as many orbs as you can": { cn: "尽可能多收集光球", tw: "盡可能多收集光球" },
  "and carry them into the steeple.": { cn: "把它们送进尖顶教堂。", tw: "把它們送進尖頂教堂。" },
  "delivered. Finished for the night?": {
    cn: "已送达。今晚就骑到这里吗？",
    tw: "已送達。今晚就騎到這裡嗎？",
  },
  "Finish Game": { cn: "结束游戏", tw: "結束遊戲" },
  "Continue riding": { cn: "继续骑行", tw: "繼續騎行" },
  "to finish": { cn: "结束", tw: "結束" },
  "rider in the painting": { cn: "位骑手在画中", tw: "位騎手在畫中" },
  "riders in the painting": { cn: "位骑手同游画中", tw: "位騎手同遊畫中" },
  "Open the game on another device on the same Wi-Fi to share the sky.": {
    cn: "在同一 Wi‑Fi 的另一个设备上打开游戏，一起分享这片星空。",
    tw: "在同一 Wi‑Fi 的另一個裝置上開啟遊戲，一起分享這片星空。",
  },
  "The Steeple": { cn: "尖顶教堂", tw: "尖頂教堂" },
  "The Painter's Knoll": { cn: "画家的山坡", tw: "畫家的山坡" },
  "Le Café de Nuit": { cn: "夜咖啡馆", tw: "夜咖啡館" },
  "Galerie du Semeur": { cn: "播种者画廊", tw: "播種者畫廊" },
  pedal: { cn: "蹬踏板", tw: "蹬踏板" },
  trick: { cn: "特技", tw: "特技" },
  talk: { cn: "搭话", tw: "搭話" },
  theater: { cn: "剧场", tw: "劇場" },
  left: { cn: "左转", tw: "左轉" },
  brake: { cn: "刹车", tw: "煞車" },
  right: { cn: "右转", tw: "右轉" },
  walk: { cn: "下车", tw: "下車" },
  chat: { cn: "聊天", tw: "聊天" },
  "leap · tap ×3 to fly": { cn: "跳跃 · 连按 3 次起飞", tw: "跳躍 · 連按 3 次起飛" },
  Leap: { cn: "跳跃", tw: "跳躍" },
  "On foot — the same button to ride again": {
    cn: "步行中 — 再按同一个键上车",
    tw: "步行中 — 再按同一個鍵上車",
  },
  "On foot — E runs · leap at a wall and hold W to climb it · F to ride again": {
    cn: "步行中 — E 奔跑 · 贴着墙起跳并按住 W 攀上去 · F 重新上车",
    tw: "步行中 — E 奔跑 · 貼著牆起跳並按住 W 攀上去 · F 重新上車",
  },
  "Ride with friends: LAN link + QR": {
    cn: "和朋友一起骑：局域网链接 + 二维码",
    tw: "和朋友一起騎：區域網路連結 + 二維碼",
  },
  "Network debug: see what the server sends (F2)": {
    cn: "网络调试：查看服务器下发的数据（F2）",
    tw: "網路除錯：查看伺服器下發的資料（F2）",
  },
  "Say something to the riders nearby (Enter)": {
    cn: "和附近的骑手说句话（Enter）",
    tw: "和附近的騎手說句話（Enter）",
  },
  "Theater mode: hide the game and just ride (T)": {
    cn: "剧场模式：隐藏界面，专心骑行（T）",
    tw: "劇場模式：隱藏介面，專心騎行（T）",
  },
  "Get off and walk, or back on the bicycle (F)": {
    cn: "下车步行，或回到自行车上（F）",
    tw: "下車步行，或回到腳踏車上（F）",
  },
  "Sound (M)": { cn: "声音（M）", tw: "聲音（M）" },
  "Back to the gallery (Esc)": { cn: "回到画廊（Esc）", tw: "回到畫廊（Esc）" },
  "Back to the town (Esc)": { cn: "回到小镇（Esc）", tw: "回到小鎮（Esc）" },
  "Say something to the riders nearby…": {
    cn: "和附近的骑手说点什么…",
    tw: "和附近的騎手說點什麼…",
  },
  Highlights: { cn: "亮点", tw: "亮點" },
  "Tab next": { cn: "Tab 下一个", tw: "Tab 下一個" },
  next: { cn: "下一个", tw: "下一個" },
  here: { cn: "此处", tw: "此處" },
  destination: { cn: "目的地", tw: "目的地" },
  steeple: { cn: "尖顶", tw: "尖頂" },
  "night café": { cn: "夜间咖啡馆", tw: "夜間咖啡館" },
  gallery: { cn: "画廊", tw: "畫廊" },
  "market square": { cn: "市集广场", tw: "市集廣場" },
  viewpoint: { cn: "观景点", tw: "觀景點" },

  "Your stars": { cn: "你的星星", tw: "你的星星" },
  "your rider name": { cn: "你的骑手名字", tw: "你的騎手名字" },
  "Post stars": { cn: "提交星星", tw: "提交星星" },
  "Nobody has caught a star yet. Be the first.": {
    cn: "还没人摘到星星，来做第一个吧。",
    tw: "還沒人摘到星星，來做第一個吧。",
  },
  "Ride again": { cn: "再骑一次", tw: "再騎一次" },
  Close: { cn: "关闭", tw: "關閉" },
  "Ride complete": { cn: "骑行结束", tw: "騎行結束" },
  "Add your stars to the night sky.": {
    cn: "把你的星星挂到夜空里。",
    tw: "把你的星星掛到夜空裡。",
  },
  "A rider name is 1–16 letters, numbers, or Chinese characters.": {
    cn: "骑手名字限 1–16 个字母、数字或汉字。",
    tw: "騎手名字限 1–16 個字母、數字或漢字。",
  },
  "Posting…": { cn: "提交中…", tw: "提交中…" },
  "The leaderboard could not be reached. Check your connection and try again.": {
    cn: "连不上排行榜，检查网络后再试。",
    tw: "連不上排行榜，檢查網路後再試。",
  },

  "Scan to join": { cn: "扫码加入", tw: "掃碼加入" },
  "same Wi-Fi": { cn: "同一 Wi‑Fi", tw: "同一 Wi‑Fi" },
  "Scan with a phone, or open this address on another computer.": {
    cn: "用手机扫码，或在另一台电脑上打开这个地址。",
    tw: "用手機掃碼，或在另一台電腦上開啟這個位址。",
  },
  copy: { cn: "复制", tw: "複製" },
  copied: { cn: "已复制", tw: "已複製" },
  "Open lobby screen ↗": { cn: "打开大厅屏幕 ↗", tw: "開啟大廳畫面 ↗" },
  "Phones: share → Add to Home Screen for a full-screen ride.": {
    cn: "手机：分享 → 添加到主屏幕，全屏骑行。",
    tw: "手機：分享 → 加入主畫面，全螢幕騎行。",
  },
  "No other Nightrider on this Wi-Fi yet.": {
    cn: "这个 Wi‑Fi 下还没有别的房间。",
    tw: "這個 Wi‑Fi 下還沒有別的房間。",
  },
  "No LAN address found — check Wi-Fi.": {
    cn: "没找到局域网地址，检查 Wi‑Fi。",
    tw: "沒找到區域網路位址，檢查 Wi‑Fi。",
  },
  "Start the Nightrider server to invite friends.": {
    cn: "先启动星夜骑手服务器，再邀请朋友。",
    tw: "先啟動星夜騎手伺服器，再邀請朋友。",
  },
  "server offline": { cn: "服务器离线", tw: "伺服器離線" },

  "● live": { cn: "● 已连接", tw: "● 已連線" },
  "○ waiting": { cn: "○ 等待连接", tw: "○ 等待連線" },
  "Copy the whole trace as JSON": { cn: "复制完整记录为 JSON", tw: "複製完整記錄為 JSON" },
  "Pause the stream": { cn: "暂停数据流", tw: "暫停資料流" },
  "Clear the trace": { cn: "清空记录", tw: "清空記錄" },
  "Close (F2)": { cn: "关闭（F2）", tw: "關閉（F2）" },
  "Fetch /api/room now": { cn: "立即获取 /api/room", tw: "立即取得 /api/room" },
  "server state": { cn: "服务器状态", tw: "伺服器狀態" },
  "server: no active room yet": { cn: "服务器：还没有房间", tw: "伺服器：還沒有房間" },
  "server: unreachable": { cn: "服务器：连不上", tw: "伺服器：連不上" },
  "F2 close · S→C = server → client (decoded) · C→S = your messages": {
    cn: "F2 关闭 · S→C = 服务器 → 客户端（已解码）· C→S = 你发出的消息",
    tw: "F2 關閉 · S→C = 伺服器 → 客戶端（已解碼）· C→S = 你發出的訊息",
  },
  players: { cn: "玩家", tw: "玩家" },
  ping: { cn: "延迟", tw: "延遲" },
  pause: { cn: "暂停", tw: "暫停" },
  resume: { cn: "继续", tw: "繼續" },
  clear: { cn: "清空", tw: "清空" },

  Play: { cn: "开始", tw: "開始" },
  "Play again": { cn: "再玩一次", tw: "再玩一次" },
  "Back to the town": { cn: "回到小镇", tw: "回到小鎮" },
  "Opening…": { cn: "打开中…", tw: "開啟中…" },
  "That painting would not open — try it again": {
    cn: "这幅画打不开，再试一次。",
    tw: "這幅畫打不開，再試一次。",
  },
  "Vincent van Gogh": { cn: "文森特·梵高", tw: "文森·梵谷" },
  "The Starry Night": { cn: "星月夜", tw: "星夜" },
  "mixing the paint…": { cn: "正在调色…", tw: "正在調色…" },
  Rider: { cn: "骑手", tw: "騎手" },
  Language: { cn: "语言", tw: "語言" },

  "A red": { cn: "红色", tw: "紅色" },
  "An orange": { cn: "橙色", tw: "橙色" },
  "A yellow": { cn: "黄色", tw: "黃色" },
  "A green": { cn: "绿色", tw: "綠色" },
  "A teal": { cn: "青色", tw: "青色" },
  "A blue": { cn: "蓝色", tw: "藍色" },
  "A violet": { cn: "紫色", tw: "紫色" },
  "A pink": { cn: "粉色", tw: "粉色" },
  Teammate: { cn: "队友", tw: "隊友" },
  Ahead: { cn: "前方", tw: "前方" },
  "Behind": { cn: "后方", tw: "後方" },
  "Goal complete": { cn: "今日目标完成", tw: "今日目標完成" },

  Profiles: { cn: "档案", tw: "檔案" },
  "Rider profiles": { cn: "骑手档案", tw: "騎手檔案" },
  "Each rider keeps their own name, colour, level, stars, distance and today’s goals.": {
    cn: "每个骑手都有自己的名字、颜色、等级、星星、里程和今日目标。",
    tw: "每個騎手都有自己的名字、顏色、等級、星星、里程和今日目標。",
  },
  "New rider": { cn: "新建骑手", tw: "新增騎手" },
  "Rider name": { cn: "骑手名字", tw: "騎手名字" },
  "Create rider": { cn: "创建骑手", tw: "建立騎手" },
  Choose: { cn: "选择", tw: "選擇" },
  Playing: { cn: "使用中", tw: "使用中" },
  "Today’s ride": { cn: "今日骑行", tw: "今日騎行" },
  "Collect orbs": { cn: "收集光球", tw: "收集光球" },
  "Collect sunflowers and orbs": { cn: "采集向日葵和光球", tw: "採集向日葵和光球" },
  "Deliver to the steeple": { cn: "送达尖顶教堂", tw: "送達尖頂教堂" },
  "Ride this far": { cn: "骑行里程", tw: "騎行里程" },
  Settings: { cn: "设置", tw: "設定" },
  Display: { cn: "显示", tw: "顯示" },
  Window: { cn: "窗口", tw: "視窗" },
  "Full screen": { cn: "全屏", tw: "全螢幕" },
  "Borderless full screen": { cn: "无边框全屏", tw: "無邊框全螢幕" },
  "Time of day": { cn: "昼夜时间", tw: "晝夜時間" },
  View: { cn: "画面", tw: "畫面" },
  Zoom: { cn: "缩放", tw: "縮放" },
  "Mouse wheel also zooms while riding; this slider sets how far the camera sits by default.": {
    cn: "骑行时滚轮也能临时缩放；这里设定默认的镜头远近。",
    tw: "騎行時滾輪也能臨時縮放；這裡設定預設的鏡頭遠近。",
  },
  "Render scale": { cn: "渲染比例", tw: "渲染比例" },
  Standard: { cn: "标准", tw: "標準" },
  "Crisp 125%": { cn: "清晰 125%", tw: "清晰 125%" },
  "Fine 150%": { cn: "极清 150%", tw: "極清 150%" },
  "Render scale: higher is sharper and heavier on the GPU. The game never lowers it on its own.": {
    cn: "渲染比例：越高越清晰，也越吃显卡。游戏不会自己往下调。",
    tw: "渲染比例：越高越清晰，也越吃顯示卡。遊戲不會自己往下調。",
  },
  "Show frame rate": { cn: "显示帧率", tw: "顯示幀率" },
  "Taken by": { cn: "已被占用：", tw: "已被佔用：" },
  "Taken by another rider": { cn: "这个颜色已经被别人穿了", tw: "這個顏色已經被別人穿了" },
  "Click to stop hearing this rider": { cn: "点一下，不再听这个骑手说话", tw: "點一下，不再聽這個騎手說話" },
  "another rider": { cn: "别的骑手", tw: "別的騎手" },
  "Sixteen colours, one rider each. A colour someone already wears belongs to them.": {
    cn: "一共 16 种颜色，一人一色；别人已经穿着的颜色就归他。",
    tw: "一共 16 種顏色，一人一色；別人已經穿著的顏色就歸他。",
  },
  "Sixteen colours. In a room each colour belongs to one rider; the server hands you a free one if yours is taken.": {
    cn: "一共 16 种颜色。进房后一色一人，你选的颜色被占了，服务器会分你一个空着的。",
    tw: "一共 16 種顏色。進房後一色一人，你選的顏色被佔了，伺服器會分你一個空著的。",
  },
  Hour: { cn: "小时", tw: "小時" },
  "Lv.": { cn: "等级", tw: "等級" },
  XP: { cn: "经验", tw: "經驗" },
  km: { cn: "公里", tw: "公里" },
  Enter: { cn: "回车", tw: "Enter 鍵" },
  Space: { cn: "空格", tw: "空白鍵" },
  "The host controls the sun. Your view follows automatically.": {
    cn: "由房主控制太阳，你的画面会自动跟随。",
    tw: "由房主控制太陽，你的畫面會自動跟隨。",
  },
  "The sun follows the shared pool: sunflowers by day, orbs by night. Only the host can drag it.": {
    cn: "太阳跟着共享池走：白天攒向日葵，夜里攒光球。只有房主能手动拨动。",
    tw: "太陽跟著共享池走：白天攢向日葵，夜裡攢光球。只有房主能手動撥動。",
  },
  "The sun follows the shared pool. You can drag it — it holds until the next change of day or night.": {
    cn: "太阳跟着共享池走。你也可以手动拨动——它会停在那里，直到下一次昼夜更替。",
    tw: "太陽跟著共享池走。你也可以手動撥動——它會停在那裡，直到下一次晝夜更替。",
  },
  "No room yet: the sun follows what you gather. Drag to set it by hand.": {
    cn: "还没进房间：太阳跟着你攒的东西走。也可以拖动滑杆手动设定。",
    tw: "還沒進房間：太陽跟著你攢的東西走。也可以拖動滑桿手動設定。",
  },
  "The sun follows the shared pool: sunflowers by day, orbs by night.": {
    cn: "太阳跟着共享池走：白天攒向日葵，夜里攒光球。",
    tw: "太陽跟著共享池走：白天攢向日葵，夜裡攢光球。",
  },
  // —— 共享池 / 天时 ——
  Day: { cn: "白天", tw: "白天" },
  Dusk: { cn: "黄昏", tw: "黃昏" },
  Night: { cn: "夜晚", tw: "夜晚" },
  Dawn: { cn: "黎明", tw: "黎明" },
  Pool: { cn: "总数量", tw: "總數量" },
  sunflowers: { cn: "向日葵", tw: "向日葵" },
  orbs: { cn: "光球", tw: "光球" },
  "Sunflowers grow on the roads by day.": {
    cn: "白天，路上长的是向日葵。",
    tw: "白天，路上長的是向日葵。",
  },
  "Gather 1000 together and the night comes.": {
    cn: "大家一起攒够 1000 朵，夜晚就会降临。",
    tw: "大家一起攢夠 1000 朵，夜晚就會降臨。",
  },
  "Orbs grow on the roads by night.": {
    cn: "夜里，路上长的是光球。",
    tw: "夜裡，路上長的是光球。",
  },
  "Gather 1000 together and the day comes.": {
    cn: "大家一起攒够 1000 颗，天就亮了。",
    tw: "大家一起攢夠 1000 顆，天就亮了。",
  },
  "You are the host. Drag the hour to move the sun for everyone.": {
    cn: "你是房主。拖动小时滑杆，所有骑手会一起看到同一片天空。",
    tw: "你是房主。拖動小時滑桿，所有騎手會一起看到同一片天空。",
  },
  "No room yet: the sun moves on its own, or drag to set it.": {
    cn: "还没进房间：太阳会自动走，也可以拖动滑杆直接设定。",
    tw: "還沒進房間：太陽會自動走，也可以拖動滑桿直接設定。",
  },
  Music: { cn: "背景音乐", tw: "背景音樂" },
  Mute: { cn: "静音", tw: "靜音" },
  "Music volume": { cn: "音乐音量", tw: "音樂音量" },
  "Display switching applies to the desktop app. Your choice is remembered.": {
    cn: "显示模式作用于桌面版窗口，选择会被记住。",
    tw: "顯示模式作用於桌面版視窗，選擇會被記住。",
  },
  "Three tracks: Starry Night, Song of Elune, Shadowglen. They follow you from the gallery into the ride.": {
    cn: "三首曲目：Starry Night、Song of Elune、Shadowglen，从画廊一路陪你骑进画里。",
    tw: "三首曲目：Starry Night、Song of Elune、Shadowglen，從畫廊一路陪你騎進畫裡。",
  },
  "Settings are saved automatically.": { cn: "设置会自动保存。", tw: "設定會自動儲存。" },
  "Night Rider": { cn: "夜行者", tw: "夜行者" },
  "Star Gatherer": { cn: "拾星者", tw: "拾星者" },
  "Steeple Courier": { cn: "尖顶信使", tw: "尖頂信使" },
  "Sky Wanderer": { cn: "天空漫游者", tw: "天空漫遊者" },
  "Painter of the Night": { cn: "夜色画师", tw: "夜色畫師" },
  "Server connection lost — returned to the gallery.": {
    cn: "与服务器的连接断了，已自动返回主界面。",
    tw: "與伺服器的連線中斷，已自動返回主畫面。",
  },
  "The 3D view was lost — restoring the painting…": {
    cn: "3D 画面丢失了，正在恢复画面…",
    tw: "3D 畫面遺失了，正在恢復畫面…",
  },
  "The 3D view stopped updating — reloading the painting…": {
    cn: "3D 画面停止刷新了，正在重新加载画面…",
    tw: "3D 畫面停止更新了，正在重新載入畫面…",
  },
  "Controller — A leap (×3 fly) · RT pedal · LT brake · X tricks · B walk · Y theater": {
    cn: "手柄——A 跳跃（连按 3 次起飞）· RT 踩踏 · LT 刹车 · X 特技 · B 下车 · Y 剧场",
    tw: "手把——A 跳躍（連按 3 次起飛）· RT 踩踏 · LT 煞車 · X 特技 · B 下車 · Y 劇場",
  },
  "That line was not passed on": { cn: "这句话没有传出去。", tw: "這句話沒有傳出去。" },
  "The other riders cannot be reached just now": {
    cn: "现在联系不上其他骑手。",
    tw: "現在聯絡不上其他騎手。",
  },
  "You will not hear that rider again this ride": {
    cn: "这趟骑行里你不会再听到那位骑手说话。",
    tw: "這趟騎行裡你不會再聽到那位騎手說話。",
  },
  "Sound is off — press M to hear the townsfolk": {
    cn: "声音关着——按 M 才能听到镇民说话。",
    tw: "聲音關著——按 M 才能聽到鎮民說話。",
  },
  "Wings!  Hold SPACE to fly": { cn: "展翅飞翔！按住空格起飞。", tw: "展翅飛翔！按住空白鍵起飛。" },
  "Tonight the rooftops are streets too — leap off them:  W/S flip · A/D spin · E style": {
    cn: "今晚屋顶也是街道——跳上去再冲出去：W/S 空翻 · A/D 转体 · E 花式",
    tw: "今晚屋頂也是街道——跳上去再衝出去：W/S 空翻 · A/D 轉體 · E 花式",
  },
  "A stray star from the rooftops  +50": { cn: "屋顶飘来一颗散星  +50", tw: "屋頂飄來一顆散星  +50" },
  "interior course unlocked": { cn: "室内路线已解锁", tw: "室內路線已解鎖" },
  "all three prisms  +400": { cn: "三块棱镜全部击碎  +400", tw: "三塊稜鏡全部擊碎  +400" },
  "found  +150": { cn: "已发现  +150", tw: "已發現  +150" },
  "cleared  +300": { cn: "已通关  +300", tw: "已通關  +300" },
  "A prism  +": { cn: "一块棱镜  +", tw: "一塊稜鏡  +" },
  delivered_to: { cn: "已送达", tw: "已送達" },

  // Arles 的地名/教堂/咖啡馆/画廊：原名是法语，界面按当前语言翻译，
  // 不再让中文界面里露出半句法语。
  "Saint-Martin": { cn: "圣马丁教堂", tw: "聖馬丁教堂" },
  "Saint-Paul": { cn: "圣保罗教堂", tw: "聖保羅教堂" },
  "Sainte-Anne": { cn: "圣安娜教堂", tw: "聖安娜教堂" },
  "Saint-Rémy": { cn: "圣雷米教堂", tw: "聖雷米教堂" },
  "Notre-Dame": { cn: "圣母院", tw: "聖母院" },
  "Saint-Trophime": { cn: "圣特罗菲姆教堂", tw: "聖特羅菲姆教堂" },
  "Sainte-Marthe": { cn: "圣玛尔大教堂", tw: "聖瑪爾大教堂" },
  "Saint-Julien": { cn: "圣朱利安教堂", tw: "聖朱利安教堂" },
  "Saint-Césaire": { cn: "圣塞泽尔教堂", tw: "聖塞澤爾教堂" },
  "Sainte-Claire": { cn: "圣克莱尔教堂", tw: "聖克萊爾教堂" },
  "Saint-Roch": { cn: "圣罗克教堂", tw: "聖羅克教堂" },
  "Saint-Honorat": { cn: "圣奥诺拉教堂", tw: "聖奧諾拉教堂" },
  "Saint-Vincent": { cn: "圣文森教堂", tw: "聖文森教堂" },
  "Sainte-Lucie": { cn: "圣露西教堂", tw: "聖露西教堂" },

  "Café de la Gare": { cn: "车站咖啡馆", tw: "車站咖啡館" },
  "Café de l’Alcazar": { cn: "阿尔卡扎咖啡馆", tw: "阿爾卡扎咖啡館" },
  "Café du Forum": { cn: "论坛咖啡馆", tw: "論壇咖啡館" },
  "Café des Étoiles": { cn: "星夜咖啡馆", tw: "星夜咖啡館" },
  "Café de Minuit": { cn: "午夜咖啡馆", tw: "午夜咖啡館" },
  "Café du Midi": { cn: "南方咖啡馆", tw: "南方咖啡館" },
  "Café Lamartine": { cn: "拉马丁咖啡馆", tw: "拉馬丁咖啡館" },
  "Café des Amis": { cn: "朋友咖啡馆", tw: "朋友咖啡館" },
  "Café de la Lune": { cn: "月亮咖啡馆", tw: "月亮咖啡館" },
  "Café du Rhône": { cn: "罗讷河咖啡馆", tw: "羅訥河咖啡館" },
  "Café des Lanternes": { cn: "灯笼咖啡馆", tw: "燈籠咖啡館" },
  "Café du Billard": { cn: "台球咖啡馆", tw: "撞球咖啡館" },

  "Galerie des Iris": { cn: "鸢尾花画廊", tw: "鳶尾花畫廊" },
  "Galerie des Tournesols": { cn: "向日葵画廊", tw: "向日葵畫廊" },
  "Galerie des Amandiers": { cn: "杏树画廊", tw: "杏樹畫廊" },
  "Galerie des Oliviers": { cn: "橄榄树画廊", tw: "橄欖樹畫廊" },
  "Galerie des Cyprès": { cn: "柏树画廊", tw: "柏樹畫廊" },
  "Galerie des Blés": { cn: "麦田画廊", tw: "麥田畫廊" },
  "Galerie des Vergers": { cn: "果园画廊", tw: "果園畫廊" },
  "Galerie de l’Arlésienne": { cn: "阿莱城姑娘画廊", tw: "阿萊城姑娘畫廊" },
  "Galerie du Zouave": { cn: "朱阿夫兵画廊", tw: "朱阿夫兵畫廊" },
  "Galerie des Moissons": { cn: "收获画廊", tw: "收穫畫廊" },
  "Galerie du Pont": { cn: "桥畔画廊", tw: "橋畔畫廊" },

  "Place du Forum": { cn: "论坛广场", tw: "論壇廣場" },
  "Place Lamartine": { cn: "拉马丁广场", tw: "拉馬丁廣場" },
  "Place de la République": { cn: "共和国广场", tw: "共和國廣場" },
  "Place des Lices": { cn: "骑士广场", tw: "騎士廣場" },
  "Place du Marché": { cn: "市场广场", tw: "市場廣場" },
  "Place aux Herbes": { cn: "香草广场", tw: "香草廣場" },
  "Place de la Fontaine": { cn: "喷泉广场", tw: "噴泉廣場" },
  "Place Voltaire": { cn: "伏尔泰广场", tw: "伏爾泰廣場" },
  "Place des Platanes": { cn: "梧桐广场", tw: "梧桐廣場" },
  "Place du Midi": { cn: "南方广场", tw: "南方廣場" },
  "Place des Étoiles": { cn: "星夜广场", tw: "星夜廣場" },
  "Place du Puits": { cn: "水井广场", tw: "水井廣場" },

  "Big air": { cn: "大飞跃", tw: "大飛躍" },
  "Superman": { cn: "超人", tw: "超人" },
  "No-hander": { cn: "撒把", tw: "撒把" },
  "Tailwhip": { cn: "甩尾", tw: "甩尾" },
  "Bailed": { cn: "摔了", tw: "摔了" },
  "Backflip": { cn: "后空翻", tw: "後空翻" },
  "Front flip": { cn: "前空翻", tw: "前空翻" },
  "Double ": { cn: "双重", tw: "雙重" },
  "Triple ": { cn: "三重", tw: "三重" },
  "Quad ": { cn: "四重", tw: "四重" },

  // 镇民台词（audio/hails.js）：全部按四语逐句翻译，中文界面不再夹英文字幕。
  "Bonsoir! What a sky we have tonight.": { cn: "晚上好！今晚的天空真美。", tw: "晚上好！今晚的天空真美。" },
  "Well now, a bicycle at this hour!": { cn: "哎呀，这个时辰还有自行车！", tw: "哎呀，這個時辰還有自行車！" },
  "Good evening. You are not from our street, I think?": { cn: "晚上好。你不是这条街的人吧？", tw: "晚上好。你不是這條街的人吧？" },
  "Oh! You are all lit up like a lantern.": { cn: "哦！你亮得像盏灯笼。", tw: "哦！你亮得像盞燈籠。" },
  "Mind the corner, it is darker than it looks.": { cn: "小心拐角，那里比看上去更暗。", tw: "小心轉角，那裡比看上去更暗。" },
  "In a hurry, or only showing off?": { cn: "赶时间，还是只是炫耀？", tw: "趕時間，還是只是炫耀？" },
  "Come by the fountain if you are thirsty.": { cn: "渴了就来喷泉边。", tw: "渴了就來噴泉邊。" },
  "My mother rode like that once. Bonsoir, traveller.": { cn: "我母亲也曾这样骑过。晚安，旅人。", tw: "我母親也曾這樣騎過。晚安，旅人。" },
  "The whole town is out tonight, and now you!": { cn: "今晚全城都出来了，现在还有你！", tw: "今晚全城都出來了，現在還有你！" },
  "Listen. You can almost hear the stars turning.": { cn: "听，几乎能听见星星转动。", tw: "聽，幾乎能聽見星星轉動。" },
  "Mon Dieu, you gave me a start!": { cn: "天哪，你吓我一跳！", tw: "天哪，你嚇我一跳！" },
  "Rest your legs a moment, if you like.": { cn: "愿意的话，歇歇腿吧。", tw: "願意的話，歇歇腿吧。" },

  "Good evening to you, cyclist!": { cn: "晚上好，骑手！", tw: "晚上好，騎手！" },
  "The church is north, the café is west, and I am going home.": { cn: "教堂在北边，咖啡馆在西边，我要回家了。", tw: "教堂在北邊，咖啡館在西邊，我要回家了。" },
  "Sunflowers in your satchel? At night?": { cn: "你包里有向日葵？大晚上？", tw: "你包裡有向日葵？大晚上？" },
  "Bonsoir. What is it you are collecting?": { cn: "晚上好。你在收集什么？", tw: "晚上好。你在收集什麼？" },
  "You look as if you have ridden a long way.": { cn: "你看起来骑了很远。", tw: "你看起來騎了很遠。" },
  "Lovely evening for it, is it not?": { cn: "今晚很适合骑行，不是吗？", tw: "今晚很適合騎行，不是嗎？" },
  "Careful, the cobbles here have opinions.": { cn: "小心，这里的石板路有脾气。", tw: "小心，這裡的石板路有脾氣。" },
  "If you are lost, just ask. Everyone does.": { cn: "迷路就问，大家都这样。", tw: "迷路就問，大家都這樣。" },
  "Oh! I did not hear you coming.": { cn: "哦！我没听见你过来。", tw: "哦！我沒聽見你過來。" },
  "Prettiest town in Provence, and you may quote me.": { cn: "普罗旺斯最漂亮的小镇，你可以引用我。", tw: "普羅旺斯最漂亮的小鎮，你可以引用我。" },
  "The lamps were only just lit. You are right on time.": { cn: "灯刚点亮，你来得正好。", tw: "燈剛點亮，你來得正好。" },
  "Slow down, you will blow my hat off!": { cn: "慢点，你要把我的帽子吹掉了！", tw: "慢點，你要把我的帽子吹掉了！" },

  "Oh, hello! Is that a real bicycle?": { cn: "哦，你好！那是真自行车吗？", tw: "哦，你好！那是真自行車嗎？" },
  "You are glowing! Did you know you are glowing?": { cn: "你在发光！你知道自己在发光吗？", tw: "你在發光！你知道自己在發光嗎？" },
  "Bonsoir, bonsoir! Isn’t it a perfect night?": { cn: "晚上好，晚上好！这夜晚不完美吗？", tw: "晚上好，晚上好！這夜晚不完美嗎？" },
  "Where do all those little lights go, in the end?": { cn: "那些小光点最后都去哪儿了？", tw: "那些小光點最後都去哪兒了？" },
  "Race you to the corner! No, no, I am joking.": { cn: "比赛到拐角！不，不，我开玩笑。", tw: "比賽到轉角！不，不，我開玩笑。" },
  "I love it when the riders come through.": { cn: "我喜欢骑手们经过的时候。", tw: "我喜歡騎手們經過的時候。" },
  "Between us, the best stars are up on the roofs.": { cn: "悄悄说，最好的星星在屋顶上。", tw: "悄悄說，最好的星星在屋頂上。" },
  "Hello there! Mind the cat by the doorstep.": { cn: "你好呀！小心门口的猫。", tw: "你好呀！小心門口的貓。" },
  "Tiens! A visitor, and such a hat!": { cn: "咦！来了位客人，还戴这样的帽子！", tw: "咦！來了位客人，還戴這樣的帽子！" },
  "I could look at that sky until morning.": { cn: "我能看这片天空看到天亮。", tw: "我能看這片天空看到天亮。" },
  "You ring no bell? How are we to know you are coming?": { cn: "你不按铃？我们怎么知道你要来？", tw: "你不按鈴？我們怎麼知道你要來？" },
  "Good evening! Stay as long as you please.": { cn: "晚上好！想待多久都行。", tw: "晚上好！想待多久都行。" },

  "Another one on wheels. The town is overrun.": { cn: "又一个骑轮子的，全镇都挤满了。", tw: "又一個騎輪子的，全鎮都擠滿了。" },
  "Bonsoir. Try not to run anyone over, hm?": { cn: "晚上好。尽量别撞到人，嗯？", tw: "晚上好。盡量別撞到人，嗯？" },
  "Nice hat. Did you win it at the fair?": { cn: "好帽子。集市上赢来的？", tw: "好帽子。集市上贏來的？" },
  "You lot never walk anywhere, do you?": { cn: "你们这些人从不肯走路，是吧？", tw: "你們這些人從不肯走路，是吧？" },
  "So, what does one do with a satchel full of stars?": { cn: "那么，一包星星能拿来做什么？", tw: "那麼，一包星星能拿來做什麼？" },
  "Ah, go on then, good evening to you.": { cn: "唉，去吧，晚上好。", tw: "唉，去吧，晚上好。" },
  "Some of us have to carry our shopping, you know.": { cn: "我们有些人得自己拎东西，你知道的。", tw: "我們有些人得自己拎東西，你知道的。" },
  "Do a trick! Go on, I saw the last one.": { cn: "来个特技！来吧，上一个我看见了。", tw: "來個特技！來吧，上一個我看見了。" },
  "Evening! You have picked a good night to be lost.": { cn: "晚上好！你选了个迷路的好夜晚。", tw: "晚上好！你選了個迷路的好夜晚。" },
  "They say the café keeper never sleeps. I believe it.": { cn: "他们说咖啡馆老板从不睡觉，我信。", tw: "他們說咖啡館老闆從不睡覺，我信。" },
  "Oh, it is you again. Or one just like you.": { cn: "哦，又是你。或者像你的人。", tw: "哦，又是你。或者像你的人。" },
  "Watch the step there. And bonsoir.": { cn: "小心那级台阶。晚安。", tw: "小心那級台階。晚安。" },

  "Good evening, my friend. A fine night to be abroad.": { cn: "晚上好，朋友。出门的好夜晚。", tw: "晚上好，朋友。出門的好夜晚。" },
  "You know, I have never seen the stars so low.": { cn: "知道吗，我从没见过星星这么低。", tw: "知道嗎，我從沒見過星星這麼低。" },
  "A bicycle! In my day we had mules.": { cn: "自行车！我那时候骑骡子。", tw: "自行車！我那時候騎騾子。" },
  "If it is the steeple you want, follow the lights.": { cn: "要去尖顶教堂的话，跟着灯光走。", tw: "要去尖頂教堂的話，跟著燈光走。" },
  "Steady now. The street will still be here tomorrow.": { cn: "慢点。街道明天还在这儿。", tw: "慢點。街道明天還在這兒。" },
  "Tell me, does that contraption ever tire?": { cn: "告诉我，那玩意儿会累吗？", tw: "告訴我，那玩意兒會累嗎？" },
  "Bonsoir, monsieur le cycliste.": { cn: "晚上好，骑车先生。", tw: "晚上好，騎車先生。" },
  "Ah, to have young legs on a night like this.": { cn: "唉，这样的夜晚要有双年轻的腿。", tw: "唉，這樣的夜晚要有雙年輕的腿。" },
  "Mind the archways. They are lower than a man thinks.": { cn: "小心拱门，比人想的要低。", tw: "小心拱門，比人想的要低。" },
  "There now, that is a proper lantern on your handlebars.": { cn: "好了，你车把上真是盏像样的灯。", tw: "好了，你車把上真是盞像樣的燈。" },
  "They say this town was painted before it was built.": { cn: "他们说这座镇是先画出来再建的。", tw: "他們說這座鎮是先畫出來再建的。" },
  "Stop and breathe. The night is not going anywhere.": { cn: "停下来呼吸。夜晚不会跑掉。", tw: "停下來呼吸。夜晚不會跑掉。" },

  "Evening. Keep to the middle of the road.": { cn: "晚上好。走路中间。", tw: "晚上好。走路中間。" },
  "Fifty years here and I still look up.": { cn: "在这儿五十年了，我还是会抬头看。", tw: "在這兒五十年了，我還是會抬頭看。" },
  "You will want the church, I expect. North of here.": { cn: "我猜你要去教堂，在北边。", tw: "我猜你要去教堂，在北邊。" },
  "In my time, stars stayed where they were put.": { cn: "我那时候，星星都待在原位。", tw: "我那時候，星星都待在原位。" },
  "Good evening to you, young one.": { cn: "晚上好，年轻人。", tw: "晚上好，年輕人。" },
  "That is a great deal of light for one small satchel.": { cn: "一个小包里有这么多光。", tw: "一個小包裡有這麼多光。" },
  "Hm. The wind has changed. Smell the wheat?": { cn: "嗯，风向变了。闻到麦子味了吗？", tw: "嗯，風向變了。聞到麥子味了嗎？" },
  "These old knees could not pedal to the corner.": { cn: "这双老膝盖可骑不到拐角。", tw: "這雙老膝蓋可騎不到轉角。" },
  "Take your time on the hill, there is no prize for haste.": { cn: "上坡慢慢来，匆忙没有奖。", tw: "上坡慢慢來，匆忙沒有獎。" },
  "Do not mind me. I am only watching the sky.": { cn: "别管我，我只是在看天。", tw: "別管我，我只是在看天。" },
  "Well, well. A rider who slows down to say hello.": { cn: "哎呀呀，一个会慢下来打招呼的骑手。", tw: "哎呀呀，一個會慢下來打招呼的騎手。" },
  "My wife loved a night like this one.": { cn: "我妻子喜欢这样的夜晚。", tw: "我妻子喜歡這樣的夜晚。" },

  "Evening! Good night for a ride, eh?": { cn: "晚上好！适合骑车的夜晚，是吧？", tw: "晚上好！適合騎車的夜晚，是吧？" },
  "Look at you, lit up like the fair!": { cn: "看看你，亮得像集市！", tw: "看看你，亮得像集市！" },
  "Bonsoir. Need pointing anywhere?": { cn: "晚上好。要指路吗？", tw: "晚上好。要指路嗎？" },
  "Careful, friend, that corner has caught better riders than you.": { cn: "小心，朋友，那拐角坑过比你强的骑手。", tw: "小心，朋友，那轉角坑過比你強的騎手。" },
  "What do they pay you for all that starlight?": { cn: "他们为这些星光付你多少钱？", tw: "他們為這些星光付你多少錢？" },
  "If you get thirsty, the night café is always open.": { cn: "渴了的话，夜间咖啡馆一直开着。", tw: "渴了的話，夜間咖啡館一直開著。" },
  "Bet you cannot get up on the roofs with that thing.": { cn: "我打赌你骑那玩意儿上不了屋顶。", tw: "我打賭你騎那玩意兒上不了屋頂。" },
  "No rush, no rush. Nobody here is in a hurry.": { cn: "不急，不急。这里没人赶时间。", tw: "不急，不急。這裡沒人趕時間。" },
  "Now that is a fine machine.": { cn: "这真是台好机器。", tw: "這真是台好機器。" },
  "Say hello to the painter if you go up the knoll!": { cn: "上小山的话，替我向画家问好！", tw: "上小山的話，替我向畫家問好！" },
  "You missed one. Back there, by the lamp.": { cn: "你漏了一颗，在后面灯边。", tw: "你漏了一顆，在後面燈邊。" },
  "Good to see a new face. Bonsoir!": { cn: "很高兴见到新面孔。晚上好！", tw: "很高興見到新面孔。晚上好！" },

  "Good evening. Quiet night, apart from the sky.": { cn: "晚上好。除了天空，夜很安静。", tw: "晚上好。除了天空，夜很安靜。" },
  "Bonsoir. You are welcome here.": { cn: "晚上好。这里欢迎你。", tw: "晚上好。這裡歡迎你。" },
  "I wonder who hung all these lights along the road.": { cn: "不知道是谁沿路挂了这些灯。", tw: "不知道是誰沿路掛了這些燈。" },
  "A hat like that and no moustache? Shame.": { cn: "那样的帽子却没胡子？可惜。", tw: "那樣的帽子卻沒鬍子？可惜。" },
  "The square is just ahead, if you want company.": { cn: "广场就在前面，如果你想找人作伴。", tw: "廣場就在前面，如果你想找人作伴。" },
  "Hear that? The fiddler is at it again.": { cn: "听见了吗？提琴手又开始了。", tw: "聽見了嗎？提琴手又開始了。" },
  "Ride safe. The lanes narrow past the olive trees.": { cn: "骑稳点。过了橄榄树，小路会变窄。", tw: "騎穩點。過了橄欖樹，小路會變窄。" },
  "You carry that glow all the way to the church?": { cn: "你要把那些光一路带到教堂？", tw: "你要把那些光一路帶到教堂？" },
  "My dog thinks you are a comet.": { cn: "我的狗以为你是颗彗星。", tw: "我的狗以為你是顆彗星。" },
  "Fine evening. Fine evening indeed.": { cn: "好夜晚。真是好夜晚。", tw: "好夜晚。真是好夜晚。" },
  "Do not let me keep you. But do come back.": { cn: "别让我耽误你。但一定要回来。", tw: "別讓我耽誤你。但一定要回來。" },
  "Ah, a rider. The night is complete.": { cn: "啊，一位骑手。夜晚完整了。", tw: "啊，一位騎手。夜晚完整了。" },

  "Look, look at that sky! The stars are never still, you see.": { cn: "看，看那片天空！星星从不静止，你明白吗。", tw: "看，看那片天空！星星從不靜止，你明白嗎。" },
  "The night is more alive, and more richly coloured, than the day. I am sure of it.": { cn: "夜晚比白天更有生命，色彩也更丰富。我确信。", tw: "夜晚比白天更有生命，色彩也更豐富。我確信。" },
  "Ah, bonsoir. Forgive the paint, I have been at this since dusk.": { cn: "啊，晚上好。原谅我一身颜料，我从黄昏画到现在。", tw: "啊，晚上好。原諒我一身顏料，我從黃昏畫到現在。" },
  "The cypresses! Nobody has painted them as I see them. Black flames, reaching up.": { cn: "那些柏树！没人像我这样画它们。黑色火焰，向上伸展。", tw: "那些柏樹！沒人像我這樣畫它們。黑色火焰，向上伸展。" },
  "I must write to my brother Theo about this blue. He will not believe it.": { cn: "我得写信给弟弟提奥，说说这种蓝。他不会信。", tw: "我得寫信給弟弟提奧，說說這種藍。他不會信。" },
  "They think me mad in the town. Perhaps. But listen, how the yellow sings!": { cn: "镇上的人觉得我疯了。也许吧。但听，黄色在歌唱！", tw: "鎮上的人覺得我瘋了。也許吧。但聽，黃色在歌唱！" },
  "When I need something greater than myself, I go out at night and paint the stars.": { cn: "当我需要比自己更伟大的东西，我就夜里出去画星星。", tw: "當我需要比自己更偉大的東西，我就夜裡出去畫星星。" },
  "Cobalt, ultramarine, and a little citron for the moon. There! Do you see it?": { cn: "钴蓝、群青，再加一点香橼黄给月亮。看！看到了吗？", tw: "鈷藍、群青，再加一點香櫞黃給月亮。看！看到了嗎？" },
  "Stay a moment. One must look a long while before the sky gives itself up.": { cn: "留一会儿。得看很久，天空才肯显露自己。", tw: "留一會兒。得看很久，天空才肯顯露自己。" },
  "I dream my painting first, you know. And then I paint my dream.": { cn: "我先梦见我的画，然后画我的梦。", tw: "我先夢見我的畫，然後畫我的夢。" },
  "Nobody buys them. No matter. The work is the thing.": { cn: "没人买。没关系。作品本身才重要。", tw: "沒人買。沒關係。作品本身才重要。" },
  "You ride through it just as I paint it, all swirl and hurry. Good. Good!": { cn: "你骑过它的样子就像我画它，旋转又匆忙。好，好！", tw: "你騎過它的樣子就像我畫它，旋轉又匆忙。好，好！" },

  // ---- 竖排主菜单 / 创建主机 / 关于 ----
  "Create game": { cn: "创建主机", tw: "建立主機" },
  "Host a ride in this painting": { cn: "在这幅画里开一局", tw: "在這幅畫裡開一局" },
  "Join game": { cn: "加入游戏", tw: "加入遊戲" },
  "Pick a room on this Wi‑Fi": { cn: "挑一个这片 Wi‑Fi 下的房间", tw: "挑一個這片 Wi‑Fi 下的房間" },
  "Display, sound, colour, language": { cn: "画面、声音、颜色、语言", tw: "畫面、聲音、顏色、語言" },
  "About": { cn: "关于", tw: "關於" },
  "The painting, the controls, the credits": { cn: "这幅画、操作方式、以及致谢", tw: "這幅畫、操作方式、以及致謝" },
  "Quit": { cn: "退出", tw: "退出" },
  "Leave the gallery": { cn: "离开画廊", tw: "離開畫廊" },
  "Create a room": { cn: "开一局", tw: "開一局" },
  "Room name": { cn: "房间名", tw: "房間名" },
  "Public room": { cn: "公开房间", tw: "公開房間" },
  "Public: this room shows up on the Wi‑Fi list and takes up to 16 riders.": { cn: "公开：房间会出现在局域网的房间列表里，最多 16 位骑手。", tw: "公開：房間會出現在區域網路的房間列表裡，最多 16 位騎手。" },
  "Private: this room is not listed and only you can join — a solo ride that still runs on the server.": { cn: "不公开：房间不上列表，只有你能进——还是同一台服务器带着你一个人骑。", tw: "不公開：房間不上列表，只有你能進——還是同一台伺服器帶著你一個人騎。" },
  "A colour someone already wears in a public room belongs to them. The server decides when you walk in.": { cn: "公开房间里已经被别人穿上的颜色归他；你进门那一刻由服务器裁决。", tw: "公開房間裡已經被別人穿上的顏色歸他；你進門那一刻由伺服器裁決。" },
  "Start riding": { cn: "开始骑行", tw: "開始騎行" },
  "Cancel": { cn: "取消", tw: "取消" },
  "Back to the gallery": { cn: "回到画廊", tw: "回到畫廊" },
  "← 返回": { cn: "← 返回", tw: "← 返回", en: "← Back" },
  "Back": { cn: "返回", tw: "返回" },
  "Frame rate is measured from real frame times. Press F3 while riding for the hitch panel: the last 180 frames plus every long frame's cause.": {
    cn: "帧率按真实帧时间算。骑行中按 F3 打开掉帧面板：最近 180 帧的条形图，以及每次长帧的现场（JS 耗时、区块构建、网络补丁）。",
    tw: "幀率按真實幀時間算。騎行中按 F3 打開掉幀面板：最近 180 幀的長條圖，以及每次長幀的現場（JS 耗時、區塊構建、網路補丁）。",
  },
  "Controls": { cn: "操作", tw: "操作" },
  "steer": { cn: "转向", tw: "轉向" },
  "leap (tap three times to fly)": { cn: "起跳（连按三次会飞）", tw: "起跳（連按三次會飛）" },
  "Made with": { cn: "用了这些", tw: "用了這些" },
  "Main menu": { cn: "主菜单", tw: "主選單" },
  "A bicycle ride through The Starry Night, painted by Vincent van Gogh in 1889.": { cn: "一场骑着自行车穿过《星月夜》的旅行——梵高 1889 年画的这幅画。", tw: "一場騎著自行車穿過《星月夜》的旅行——梵谷 1889 年畫的這幅畫。" },
  "Every rider in a room shares one sky. Sunflowers grow on the road by day, orbs by night; the whole room fills one pool, and the pool turns the hours. Ride what you gather into the steeple and climb the star list.": { cn: "一个房间里的人共用一片天。白天路上长向日葵，夜里长光球；全房间一起攒一个池子，池子推动天时。把你采到的东西送进尖顶，星星榜上就会往上爬。", tw: "一個房間裡的人共用一片天。白天路上長向日葵，夜裡長光球；全房間一起攢一個池子，池子推動天時。把你採到的東西送進尖頂，星星榜上就會往上爬。" },
  "No answer from the room server. Is the host still running?": { cn: "房间服务器没有应答。主机还开着吗？", tw: "房間伺服器沒有回應。主機還開著嗎？" },
  "Close this tab (Ctrl+W) to leave the gallery.": { cn: "关掉这个标签页（Ctrl+W）就离开画廊。", tw: "關掉這個分頁（Ctrl+W）就離開畫廊。" },

  // ---- 加入游戏（两栏） ----
  "Rooms on this Wi‑Fi": { cn: "这片 Wi‑Fi 下的房间", tw: "這片 Wi‑Fi 下的房間" },
  "Refresh": { cn: "刷新", tw: "重新整理" },
  "Join selected room": { cn: "加入所选房间", tw: "加入所選房間" },
  "Join with code": { cn: "用房间码加入", tw: "用房間碼加入" },
  "Pick a room on the left first.": { cn: "先在左边选一个房间。", tw: "先在左邊選一個房間。" },
  "Open": { cn: "可加入", tw: "可加入" },
  "How joining works": { cn: "怎么加入", tw: "怎麼加入" },
  "Room codes are 4–12 characters. The host sends you one; type it here.": {
    cn: "房间码 4–12 位，房主发给你之后填在这里。",
    tw: "房間碼 4–12 位，房主發給你之後填在這裡。",
  },
  "On the same Wi‑Fi the room shows up in the list on the left — no code needed.": {
    cn: "连同一个 Wi‑Fi 的话，房间会自己出现在左边列表里，不用码。",
    tw: "連同一個 Wi‑Fi 的話，房間會自己出現在左邊列表裡，不用碼。",
  },
  "16 riders per room, one colour each. The board only shows colours still free.": {
    cn: "一间房最多 16 位骑手，一人一色；色板只画还空着的颜色。",
    tw: "一間房最多 16 位騎手，一人一色；色盤只畫還空著的顏色。",
  },
  "Before you ride": { cn: "开局之前", tw: "開局之前" },
  "Every ride starts at night, 22:30. The street grows light orbs; 1000 of them and the sky turns morning.": {
    cn: "每一局都从夜里 22:30 开始，路上长的是光球；大家攒够 1000 颗，天就亮了。",
    tw: "每一局都從夜裡 22:30 開始，路上長的是光球；大家攢夠 1000 顆，天就亮了。",
  },
  "Public rooms show up on this Wi‑Fi. Turn it off and the room stays off the list with a single seat.": {
    cn: "公开房间会出现在这片 Wi‑Fi 的列表里；关掉就只有你一个人，也不上列表。",
    tw: "公開房間會出現在這片 Wi‑Fi 的列表裡；關掉就只有你一個人，也不上列表。",
  },
};

/**
 * 荷兰语。键和 DICT 的英文原文一一对应；漏掉的键会退回英文，方便检查。
 */
const NL = {
  "Starry Nightrider": "Starry Nightrider",
  "after Vincent van Gogh · The Starry Night, 1889": "na Vincent van Gogh · De sterrennacht, 1889",
  "after Vincent van Gogh ·": "na Vincent van Gogh ·",
  ", 1889": ", 1889",
  "Step into the painting": "Stap in het schilderij",
  "Solo ride": "Solo rijden",
  "Create room": "Kamer maken",
  "Join room": "Kamer joinen",
  "LAN rooms": "LAN-kamers",
  "Join a room": "Join een kamer",
  "Rider colour": "Kleur van je renner",
  "Room code": "Kamercode",
  Room: "Kamer",
  "Copy room code": "Kamercode kopiëren",
  Join: "Joinen",
  "Scan LAN again": "LAN opnieuw scannen",
  "Scanning the LAN…": "LAN wordt gescand…",
  "Scanning the Wi‑Fi…": "Deze Wi‑Fi wordt gescand…",
  "Rooms found on this Wi-Fi.": "Kamers op dit Wi-Fi-netwerk.",
  "No rooms found on this Wi-Fi yet.": "Nog geen kamers op dit Wi-Fi-netwerk.",
  "Local server is not running.": "Lokale server draait niet.",
  "That room is full.": "Die kamer is vol.",
  "Free colours": "Vrije kleuren",
  Select: "Kies",
  Full: "vol",
  "Pick this colour": "Kies deze kleur",
  "Enter a room code to see which colours are still free.":
    "Voer een kamercode in om te zien welke kleuren nog vrij zijn.",
  "{n} of {max} colours still free in this room.": "Nog {n} van de 16 kleuren vrij in deze kamer.",
  "This server is full ({max}/{max}). Try another room.":
    "Deze server is vol (16/16). Probeer een andere kamer.",
  "Enter the six-character room code.": "Voer de kamercode van zes tekens in.",
  "No room with that code.": "Geen kamer met die code.",
  "Room code copied": "Kamercode gekopieerd",
  "Star leaderboard": "Sterrenklassement",
  "Ride with friends": "Rijden met vrienden",
  "Tonight's stars": "Sterren van vanavond",
  delivered: "afgeleverd",
  "Collect as many orbs as you can": "Verzamel zoveel bollen als je kunt",
  "and carry them into the steeple.": "en breng ze naar de torenspits.",
  "delivered. Finished for the night?": "afgeleverd. Klaar voor vanavond?",
  "Finish Game": "Spel beëindigen",
  "Continue riding": "Doorrijden",
  "to finish": "om te eindigen",
  "rider in the painting": "renner in het schilderij",
  "riders in the painting": "renners in het schilderij",
  "Open the game on another device on the same Wi-Fi to share the sky.": "Open het spel op een ander toestel op hetzelfde Wi-Fi-netwerk om de hemel te delen.",
  "The Steeple": "De torenspits",
  "The Painter's Knoll": "De heuvel van de schilder",
  "Le Café de Nuit": "Le Café de Nuit",
  pedal: "trappen",
  trick: "truc",
  talk: "praten",
  theater: "theater",
  left: "links",
  brake: "remmen",
  right: "rechts",
  walk: "lopen",
  chat: "chat",
  "leap · tap ×3 to fly": "sprong · 3× tikken om te vliegen",
  Leap: "Springen",
  "On foot — the same button to ride again": "Te voet — dezelfde knop om weer te fietsen",
  "On foot — E runs · leap at a wall and hold W to climb it · F to ride again":
    "Te voet — E rent · spring tegen een muur en houd W vast om te klimmen · F om weer te fietsen",
  "Ride with friends: LAN link + QR": "Rijden met vrienden: LAN-link + QR",
  "Network debug: see what the server sends (F2)": "Netwerkdebug: bekijk wat de server stuurt (F2)",
  "Say something to the riders nearby (Enter)": "Zeg iets tegen de renners in de buurt (Enter)",
  "Theater mode: hide the game and just ride (T)": "Theatermodus: verberg het spel en rijd gewoon (T)",
  "Get off and walk, or back on the bicycle (F)": "Stap af en loop, of weer op de fiets (F)",
  "Sound (M)": "Geluid (M)",
  "Back to the gallery (Esc)": "Terug naar de galerie (Esc)",
  "Back to the town (Esc)": "Terug naar de stad (Esc)",
  "Say something to the riders nearby…": "Zeg iets tegen de renners in de buurt…",
  Highlights: "Hoogtepunten",
  "Tab next": "Tab volgende",
  next: "volgende",
  here: "hier",
  destination: "bestemming",
  steeple: "torenspits",
  "night café": "nachtcafé",
  gallery: "galerie",
  "market square": "markplein",
  viewpoint: "uitzichtpunt",
  "Your stars": "Je sterren",
  "your rider name": "je rennernaam",
  "Post stars": "Sterren posten",
  "Nobody has caught a star yet. Be the first.": "Nog niemand heeft een ster gevangen. Wees de eerste.",
  "Ride again": "Opnieuw rijden",
  Close: "Sluiten",
  "Ride complete": "Rit voltooid",
  "Add your stars to the night sky.": "Voeg je sterren toe aan de nachthemel.",
  "A rider name is 1–16 letters, numbers, or Chinese characters.": "Een rennernaam bestaat uit 1–16 letters, cijfers of Chinese tekens.",
  "Posting…": "Posten…",
  "The leaderboard could not be reached. Check your connection and try again.": "Het klassement is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.",
  "Scan to join": "Scannen om te joinen",
  "same Wi-Fi": "zelfde Wi-Fi",
  "Scan with a phone, or open this address on another computer.": "Scan met een telefoon, of open dit adres op een andere computer.",
  copy: "kopiëren",
  copied: "gekopieerd",
  "Open lobby screen ↗": "Lobbyscherm openen ↗",
  "Phones: share → Add to Home Screen for a full-screen ride.": "Telefoons: delen → Voeg toe aan beginscherm voor volledig scherm.",
  "No other Nightrider on this Wi-Fi yet.": "Nog geen andere Nightrider op dit Wi-Fi-netwerk.",
  "No LAN address found — check Wi-Fi.": "Geen LAN-adres gevonden — controleer Wi-Fi.",
  "Start the Nightrider server to invite friends.": "Start de Nightrider-server om vrienden uit te nodigen.",
  "server offline": "server onbereikbaar",
  "● live": "● live",
  "○ waiting": "○ wachten",
  "Copy the whole trace as JSON": "Kopieer het volledige spoor als JSON",
  "Pause the stream": "Stream pauzeren",
  "Clear the trace": "Spoor wissen",
  "Close (F2)": "Sluiten (F2)",
  "Fetch /api/room now": "Nu /api/room ophalen",
  "server state": "serverstatus",
  "server: no active room yet": "server: nog geen actieve kamer",
  "server: unreachable": "server: onbereikbaar",
  "F2 close · S→C = server → client (decoded) · C→S = your messages": "F2 sluiten · S→C = server → client (gedecodeerd) · C→S = jouw berichten",
  players: "spelers",
  ping: "ping",
  pause: "pauzeren",
  resume: "voortzetten",
  clear: "wissen",
  Play: "Spelen",
  "Play again": "Opnieuw spelen",
  "Back to the town": "Terug naar de stad",
  "Opening…": "Openen…",
  "That painting would not open — try it again": "Dat schilderij ging niet open — probeer het opnieuw",
  "Vincent van Gogh": "Vincent van Gogh",
  "The Starry Night": "De sterrennacht",
  "mixing the paint…": "verf mengen…",
  Rider: "Renner",
  Language: "Taal",
  "A red": "Een rood",
  "An orange": "Een oranje",
  "A yellow": "Een geel",
  "A green": "Een groen",
  "A teal": "Een blauwgroen",
  "A blue": "Een blauw",
  "A violet": "Een violet",
  "A pink": "Een roze",
  Teammate: "Teamgenoot",
  delivered_to: "afgeleverd",
  Ahead: "Voor je",
  Behind: "Achter je",
  "Goal complete": "Doel van vandaag voltooid",
  Profiles: "Profielen",
  "Rider profiles": "Rennerprofielen",
  "Each rider keeps their own name, colour, level, stars, distance and today’s goals.": "Elke renner heeft een eigen naam, kleur, niveau, sterren, afstand en doelen van vandaag.",
  "New rider": "Nieuwe renner",
  "Rider name": "Rennernaam",
  "Create rider": "Renner maken",
  Choose: "Kiezen",
  Playing: "In gebruik",
  "Today’s ride": "Rit van vandaag",
  "Collect orbs": "Bollen verzamelen",
  "Collect sunflowers and orbs": "Zonnebloemen en bollen verzamelen",
  "Deliver to the steeple": "Bij de torenspits afleveren",
  "Ride this far": "Deze afstand rijden",
  Settings: "Instellingen",
  Display: "Weergave",
  Window: "Venster",
  "Full screen": "Volledig scherm",
  "Borderless full screen": "Volledig scherm zonder rand",
  "Time of day": "Tijd van de dag",
  View: "Beeld",
  Zoom: "Zoom",
  "Mouse wheel also zooms while riding; this slider sets how far the camera sits by default.":
    "Het muiswiel zoomt ook tijdens het rijden; deze schuif bepaalt de standaard camerafstand.",
  "Render scale": "Renderresolutie",
  Standard: "Standaard",
  "Crisp 125%": "Scherp 125%",
  "Fine 150%": "Fijn 150%",
  "Render scale: higher is sharper and heavier on the GPU. The game never lowers it on its own.":
    "Renderresolutie: hoger is scherper en zwaarder voor de GPU. Het spel verlaagt dit nooit vanzelf.",
  "Show frame rate": "Framerate tonen",
  "Taken by": "Al gedragen door",
  "Taken by another rider": "Deze kleur is al van een andere renner",
  "Click to stop hearing this rider": "Klik om deze renner niet meer te horen",
  "another rider": "een andere renner",
  "Sixteen colours, one rider each. A colour someone already wears belongs to them.":
    "Zestien kleuren, één per renner. Een kleur die iemand al draagt, is van die renner.",
  "Sixteen colours. In a room each colour belongs to one rider; the server hands you a free one if yours is taken.":
    "Zestien kleuren. In een kamer heeft elke kleur één renner; is de jouwe bezet, dan geeft de server je een vrije.",
  Hour: "Uur",
  "Lv.": "Niv.",
  XP: "XP",
  km: "km",
  Enter: "Enter",
  Space: "Spatie",
  "The host controls the sun. Your view follows automatically.": "De gastheer bepaalt de zon. Jouw beeld volgt automatisch.",
  "The sun follows the shared pool: sunflowers by day, orbs by night. Only the host can drag it.":
    "De zon volgt de gezamenlijke pot: overdag zonnebloemen, 's nachts bollen. Alleen de gastheer kan hem verplaatsen.",
  "The sun follows the shared pool. You can drag it — it holds until the next change of day or night.":
    "De zon volgt de gezamenlijke pot. Je kunt hem verplaatsen — hij blijft staan tot de volgende wisseling van dag en nacht.",
  "No room yet: the sun follows what you gather. Drag to set it by hand.":
    "Nog geen kamer: de zon volgt wat je verzamelt. Sleep om hem zelf te zetten.",
  "The sun follows the shared pool: sunflowers by day, orbs by night.":
    "De zon volgt de gezamenlijke pot: overdag zonnebloemen, 's nachts bollen.",
  Day: "Dag",
  Dusk: "Schemering",
  Night: "Nacht",
  Dawn: "Dageraad",
  Pool: "Pot",
  sunflowers: "zonnebloemen",
  orbs: "bollen",
  "Sunflowers grow on the roads by day.": "Overdag groeien er zonnebloemen op de wegen.",
  "Gather 1000 together and the night comes.": "Verzamel er samen 1000 en de nacht valt.",
  "Orbs grow on the roads by night.": "'s Nachts groeien er bollen op de wegen.",
  "Gather 1000 together and the day comes.": "Verzamel er samen 1000 en de dag breekt aan.",
  Music: "Muziek",
  Mute: "Dempen",
  "Music volume": "Muziekvolume",
  "Display switching applies to the desktop app. Your choice is remembered.": "Weergave geldt voor de desktop-app. Je keuze wordt onthouden.",
  "Three tracks: Starry Night, Song of Elune, Shadowglen. They follow you from the gallery into the ride.": "Drie nummers: Starry Night, Song of Elune, Shadowglen. Ze gaan mee van de galerie de rit in.",
  "Settings are saved automatically.": "Instellingen worden automatisch opgeslagen.",
  "Night Rider": "Nachtrijder",
  "Star Gatherer": "Sterrenverzamelaar",
  "Steeple Courier": "Torenspitskoerier",
  "Sky Wanderer": "Hemelwandelaar",
  "Painter of the Night": "Schilder van de nacht",
  "Server connection lost — returned to the gallery.": "Serververbinding verloren — terug naar de galerie.",
  "The 3D view was lost — restoring the painting…": "Het 3D-beeld is weggevallen — het schilderij wordt hersteld…",
  "The 3D view stopped updating — reloading the painting…": "Het 3D-beeld stopt met verversen — het schilderij wordt opnieuw geladen…",
  "Controller — A leap (×3 fly) · RT pedal · LT brake · X tricks · B walk · Y theater": "Controller — A springt (3× vliegen) · RT trappen · LT remmen · X trucs · B lopen · Y theater",
  "That line was not passed on": "Die zin werd niet doorgegeven",
  "The other riders cannot be reached just now": "De andere renners zijn nu niet bereikbaar",
  "You will not hear that rider again this ride": "Je hoort die renner deze rit niet meer",
  "Sound is off — press M to hear the townsfolk": "Geluid staat uit — druk op M om de dorpelingen te horen",
  "Wings!  Hold SPACE to fly": "Spreid je vleugels! Houd SPATIE ingedrukt om te vliegen",
  "Tonight the rooftops are streets too — leap off them:  W/S flip · A/D spin · E style":
    "Vanavond zijn de daken ook straten — spring erop en eraf:  W/S flip · A/D spin · E stijl",
  "A stray star from the rooftops  +50": "Een losse ster van de daken  +50",
  "interior course unlocked": "binnenbaan ontgrendeld",
  "all three prisms  +400": "alle drie prisma's  +400",
  "found  +150": "gevonden  +150",
  "cleared  +300": "voltooid  +300",
  "A prism  +": "Een prisma  +",

  "Saint-Martin": "Sint-Maarten",
  "Saint-Paul": "Sint-Paulus",
  "Sainte-Anne": "Sint-Anna",
  "Saint-Rémy": "Sint-Rémy",
  "Notre-Dame": "Onze-Lieve-Vrouwe",
  "Saint-Trophime": "Sint-Trophimus",
  "Sainte-Marthe": "Sint-Marta",
  "Saint-Julien": "Sint-Juliaan",
  "Saint-Césaire": "Sint-Caesarius",
  "Sainte-Claire": "Sint-Clara",
  "Saint-Roch": "Sint-Rochus",
  "Saint-Honorat": "Sint-Honoratus",
  "Saint-Vincent": "Sint-Vincentius",
  "Sainte-Lucie": "Sint-Lucia",

  "Café de la Gare": "Stationcafé",
  "Café de l’Alcazar": "Alcazarcafé",
  "Café du Forum": "Forumcafé",
  "Café des Étoiles": "Sterrennachtcafé",
  "Café de Minuit": "Middernachtcafé",
  "Café du Midi": "Zuidcafé",
  "Café Lamartine": "Lamartinecafé",
  "Café des Amis": "Vriendencafé",
  "Café de la Lune": "Maanencafé",
  "Café du Rhône": "Rhônecafé",
  "Café des Lanternes": "Lantaarncafé",
  "Café du Billard": "Biljartcafé",

  "Galerie des Iris": "Irisgalerij",
  "Galerie des Tournesols": "Zonnebloemgalerij",
  "Galerie des Amandiers": "Amandelgalerij",
  "Galerie des Oliviers": "Olijvengalerij",
  "Galerie des Cyprès": "Cipressengalerij",
  "Galerie du Semeur": "Zaaiergalerij",
  "Galerie des Blés": "Korenveldsgalerij",
  "Galerie des Vergers": "Boomgaardgalerij",
  "Galerie de l’Arlésienne": "Arlésiennegelerij",
  "Galerie du Zouave": "Zoeavengalerij",
  "Galerie des Moissons": "Oogstgalerij",
  "Galerie du Pont": "Bruggalerij",

  "Place du Forum": "Forumplein",
  "Place Lamartine": "Lamartineplein",
  "Place de la République": "Republieksplein",
  "Place des Lices": "Listplein",
  "Place du Marché": "Marktplein",
  "Place aux Herbes": "Kruidenplein",
  "Place de la Fontaine": "Fonteinplein",
  "Place Voltaire": "Voltaireplein",
  "Place des Platanes": "Platanenplein",
  "Place du Midi": "Zuidplein",
  "Place des Étoiles": "Sterrenplein",
  "Place du Puits": "Putplein",

  "Big air": "Grote sprong",
  "Superman": "Superman",
  "No-hander": "Zonder handen",
  "Tailwhip": "Tailwhip",
  "Bailed": "Gecrasht",
  "Backflip": "Backflip",
  "Front flip": "Frontflip",
  "Double ": "Dubbel ",
  "Triple ": "Drievoudig ",
  "Quad ": "Viervoudig ",

  "Bonsoir! What a sky we have tonight.": "Goedenavond! Wat een hemel vanavond.",
  "Well now, a bicycle at this hour!": "Nou, een fiets op dit uur!",
  "Good evening. You are not from our street, I think?": "Goedenavond. Je bent niet van onze straat, denk ik?",
  "Oh! You are all lit up like a lantern.": "Oh! Je straalt als een lantaarn.",
  "Mind the corner, it is darker than it looks.": "Let op de hoek, het is donkerder dan het lijkt.",
  "In a hurry, or only showing off?": "Haast, of gewoon opscheppen?",
  "Come by the fountain if you are thirsty.": "Kom bij de fontein als je dorst hebt.",
  "My mother rode like that once. Bonsoir, traveller.": "Mijn moeder reed eens zo. Goedenavond, reiziger.",
  "The whole town is out tonight, and now you!": "De hele stad is vanavond buiten, en nu jij!",
  "Listen. You can almost hear the stars turning.": "Luister. Je hoort bijna de sterren draaien.",
  "Mon Dieu, you gave me a start!": "Mon Dieu, je liet me schrikken!",
  "Rest your legs a moment, if you like.": "Rust even je benen, als je wilt.",

  "Good evening to you, cyclist!": "Goedenavond, wielrenner!",
  "The church is north, the café is west, and I am going home.": "De kerk is noord, het café west, en ik ga naar huis.",
  "Sunflowers in your satchel? At night?": "Zonnebloemen in je tas? 's Nachts?",
  "Bonsoir. What is it you are collecting?": "Goedenavond. Wat verzamel je?",
  "You look as if you have ridden a long way.": "Je ziet eruit alsof je ver hebt gereden.",
  "Lovely evening for it, is it not?": "Mooie avond ervoor, nietwaar?",
  "Careful, the cobbles here have opinions.": "Voorzichtig, de kinderkopjes hebben hier meningen.",
  "If you are lost, just ask. Everyone does.": "Als je verdwaald ben, vraag het. Iedereen doet het.",
  "Oh! I did not hear you coming.": "Oh! Ik hoorde je niet komen.",
  "Prettiest town in Provence, and you may quote me.": "Mooiste stad van de Provence, en je mag me citeren.",
  "The lamps were only just lit. You are right on time.": "De lampen zijn net aan. Je ben precies op tijd.",
  "Slow down, you will blow my hat off!": "Langzamer, je blaast mijn hoed nog weg!",

  "Oh, hello! Is that a real bicycle?": "Oh, hallo! Is dat een echte fiets?",
  "You are glowing! Did you know you are glowing?": "Je gloeit! Wist je dat je gloeide?",
  "Bonsoir, bonsoir! Isn’t it a perfect night?": "Goedenavond, goedenavond! Is het geen perfecte nacht?",
  "Where do all those little lights go, in the end?": "Waar gaan al die kleine lichtjes uiteindelijk heen?",
  "Race you to the corner! No, no, I am joking.": "Race naar de hoek! Nee, nee, grapje.",
  "I love it when the riders come through.": "Ik vind het heerlijk als de ruiters langskomen.",
  "Between us, the best stars are up on the roofs.": "Tussen ons, de mooiste sterren liggen op de daken.",
  "Hello there! Mind the cat by the doorstep.": "Hallo! Let op de kat bij de deur.",
  "Tiens! A visitor, and such a hat!": "Tiens! Een bezoeker, en zo'n hoed!",
  "I could look at that sky until morning.": "Ik kan naar die hemel kijken tot de ochtend.",
  "You ring no bell? How are we to know you are coming?": "Je belt niet? Hoe weten we dat je komt?",
  "Good evening! Stay as long as you please.": "Goedenavond! Blijf zo lang je wilt.",

  "Another one on wheels. The town is overrun.": "Nog een op wielen. De stad loopt vol.",
  "Bonsoir. Try not to run anyone over, hm?": "Goedenavond. Rij niemand omver, hm?",
  "Nice hat. Did you win it at the fair?": "Mooie hoed. Heb je die op de kermis gewonnen?",
  "You lot never walk anywhere, do you?": "Jullie lopen nooit ergens heen, hè?",
  "So, what does one do with a satchel full of stars?": "Dus, wat doe je met een tas vol sterren?",
  "Ah, go on then, good evening to you.": "Ach, ga dan, goedenavond.",
  "Some of us have to carry our shopping, you know.": "Sommigen van ons moeten boodschappen dragen, weet je.",
  "Do a trick! Go on, I saw the last one.": "Doe een truc! Kom, ik zag de vorige.",
  "Evening! You have picked a good night to be lost.": "Avond! Je hebt een goede nacht gekozen om verdwaald te zijn.",
  "They say the café keeper never sleeps. I believe it.": "Ze zeggen dat de caféhouder nooit slaapt. Ik geloof het.",
  "Oh, it is you again. Or one just like you.": "Oh, jij weer. Of iemand zoals jij.",
  "Watch the step there. And bonsoir.": "Let op de tree daar. En goedenavond.",

  "Good evening, my friend. A fine night to be abroad.": "Goedenavond, vriend. Een fijne nacht om buiten te zijn.",
  "You know, I have never seen the stars so low.": "Weet je, ik heb de sterren nooit zo laag gezien.",
  "A bicycle! In my day we had mules.": "Een fiets! In mijn tijd hadden we muilezels.",
  "If it is the steeple you want, follow the lights.": "Wil je naar de torenspits, volg de lichten.",
  "Steady now. The street will still be here tomorrow.": "Rustig. De straat is morgen nog hier.",
  "Tell me, does that contraption ever tire?": "Zeg, wordt dat ding ooit moe?",
  "Bonsoir, monsieur le cycliste.": "Goedenavond, meneer de wielrenner.",
  "Ah, to have young legs on a night like this.": "Ach, jonge benen op zo'n nacht.",
  "Mind the archways. They are lower than a man thinks.": "Let op de bogen. Ze zijn lager dan je denkt.",
  "There now, that is a proper lantern on your handlebars.": "Zo, dat is een echte lantaarn op je stuur.",
  "They say this town was painted before it was built.": "Ze zeggen dat deze stad geschilderd werd voor ze gebouwd werd.",
  "Stop and breathe. The night is not going anywhere.": "Stop en adem. De nacht gaat nergens heen.",

  "Evening. Keep to the middle of the road.": "Avond. Blijf in het midden van de weg.",
  "Fifty years here and I still look up.": "Vijftig jaar hier en ik kijk nog steeds omhoog.",
  "You will want the church, I expect. North of here.": "Je wilt de kerk, neem ik aan. Noord hiervan.",
  "In my time, stars stayed where they were put.": "In mijn tijd bleven sterren waar ze stonden.",
  "Good evening to you, young one.": "Goedenavond, jongeman.",
  "That is a great deal of light for one small satchel.": "Dat is veel licht voor zo'n kleine tas.",
  "Hm. The wind has changed. Smell the wheat?": "Hm. De wind is gedraaid. Ruik je het koren?",
  "These old knees could not pedal to the corner.": "Deze oude knieën kunnen niet eens naar de hoek fietsen.",
  "Take your time on the hill, there is no prize for haste.": "Neem de tijd op de heuvel, haast heeft geen prijs.",
  "Do not mind me. I am only watching the sky.": "Let niet op mij. Ik kijk alleen naar de hemel.",
  "Well, well. A rider who slows down to say hello.": "Nou, nou. Een ruiter die afremt om hallo te zeggen.",
  "My wife loved a night like this one.": "Mijn vrouw liefde zo'n nacht.",

  "Evening! Good night for a ride, eh?": "Avond! Goede nacht voor een rit, hè?",
  "Look at you, lit up like the fair!": "Kijk jou, verlicht als de kermis!",
  "Bonsoir. Need pointing anywhere?": "Goedenavond. Moet ik je ergens heen wijzen?",
  "Careful, friend, that corner has caught better riders than you.": "Voorzichtig, vriend, die hoek heeft betere ruiters dan jij gepakt.",
  "What do they pay you for all that starlight?": "Wat betalen ze je voor al dat sterrenlicht?",
  "If you get thirsty, the night café is always open.": "Als je dorst krijgt, het nachtcafé is altijd open.",
  "Bet you cannot get up on the roofs with that thing.": "Ik wed dat je met dat ding niet op de daken komt.",
  "No rush, no rush. Nobody here is in a hurry.": "Geen haast, geen haast. Niemand hier heeft haast.",
  "Now that is a fine machine.": "Dat is een fijn apparaat.",
  "Say hello to the painter if you go up the knoll!": "Groet de schilder als je de heuvel opgaat!",
  "You missed one. Back there, by the lamp.": "Je hebt er een gemist. Daar achter, bij de lamp.",
  "Good to see a new face. Bonsoir!": "Goed een nieuw gezicht te zien. Goedenavond!",

  "Good evening. Quiet night, apart from the sky.": "Goedenavond. Stille nacht, afgezien van de hemel.",
  "Bonsoir. You are welcome here.": "Goedenavond. Je bent hier welkom.",
  "I wonder who hung all these lights along the road.": "Ik vraag me af wie al die lichten langs de weg heeft opgehangen.",
  "A hat like that and no moustache? Shame.": "Zo'n hoed en geen snor? Zonde.",
  "The square is just ahead, if you want company.": "Het plein is net vooruit, als je gezelschap wilt.",
  "Hear that? The fiddler is at it again.": "Hoor je dat? De vioolspeler is weer bezig.",
  "Ride safe. The lanes narrow past the olive trees.": "Rij veilig. De paden worden smal na de olijfbomen.",
  "You carry that glow all the way to the church?": "Draag je dat licht helemaal naar de kerk?",
  "My dog thinks you are a comet.": "Mijn hond denkt dat je een komeet bent.",
  "Fine evening. Fine evening indeed.": "Mooie avond. Echt een mooie avond.",
  "Do not let me keep you. But do come back.": "Laat me je niet ophouden. Maar kom terug.",
  "Ah, a rider. The night is complete.": "Ah, een ruiter. De nacht is compleet.",

  "Look, look at that sky! The stars are never still, you see.": "Kijk, kijk naar die hemel! De sterren staan nooit stil, zie je.",
  "The night is more alive, and more richly coloured, than the day. I am sure of it.": "De nacht is levendiger en rijker gekleurd dan de dag. Ik ben er zeker van.",
  "Ah, bonsoir. Forgive the paint, I have been at this since dusk.": "Ah, goedenavond. Vergeef de verf, ik ben hier sinds de schemering mee bezig.",
  "The cypresses! Nobody has painted them as I see them. Black flames, reaching up.": "De cipressen! Niemand heeft ze geschilderd zoals ik ze zie. Zwarte vlammen, omhoog.",
  "I must write to my brother Theo about this blue. He will not believe it.": "Ik moet mijn broer Theo over dit blauw schrijven. Hij zal het niet geloven.",
  "They think me mad in the town. Perhaps. But listen, how the yellow sings!": "Ze denken dat ik gek ben in de stad. Misschien. Maar hoor hoe het geel zingt!",
  "When I need something greater than myself, I go out at night and paint the stars.": "Als ik iets groter dan mezelf nodig heb, ga ik 's nachts naar buiten en schilder de sterren.",
  "Cobalt, ultramarine, and a little citron for the moon. There! Do you see it?": "Kobalt, ultramarijn en een beetje citroengeel voor de maan. Daar! Zie je het?",
  "Stay a moment. One must look a long while before the sky gives itself up.": "Blijf even. Je moet lang kijken voor de hemel zich prijsgeeft.",
  "I dream my painting first, you know. And then I paint my dream.": "Ik droom mijn schilderij eerst, weet je. En dan schilder ik mijn droom.",
  "Nobody buys them. No matter. The work is the thing.": "Niemand koopt ze. Geen probleem. Het werk is het ding.",
  "You ride through it just as I paint it, all swirl and hurry. Good. Good!": "Je rijd erdoorheen net als ik het schilder, vol werveling en haast. Goed. Goed!",

  // ---- hoofdmenu / kamer maken / over ----
  "Create game": "Spel maken",
  "Host a ride in this painting": "Open een rit in dit schilderij",
  "Join game": "Spel joinen",
  "Pick a room on this Wi‑Fi": "Kies een kamer op deze Wi‑Fi",
  "Display, sound, colour, language": "Beeld, geluid, kleur, taal",
  "About": "Over",
  "The painting, the controls, the credits": "Het schilderij, de besturing, de credits",
  "Quit": "Afsluiten",
  "Leave the gallery": "De galerij verlaten",
  "Create a room": "Een kamer maken",
  "Room name": "Kamernaam",
  "Public room": "Openbare kamer",
  "Public: this room shows up on the Wi‑Fi list and takes up to 16 riders.": "Openbaar: deze kamer staat in de Wi‑Fi-lijst en heeft plaats voor 16 renners.",
  "Private: this room is not listed and only you can join — a solo ride that still runs on the server.": "Privé: deze kamer staat niet in de lijst en alleen jij kunt meedoen — een solo rit die nog steeds op de server draait.",
  "A colour someone already wears in a public room belongs to them. The server decides when you walk in.": "Een kleur die iemand in een openbare kamer al draagt, is van hem. De server beslist wanneer je binnenkomt.",
  "Start riding": "Begin met rijden",
  "Cancel": "Annuleren",
  "Back to the gallery": "Terug naar de galerij",
  "← 返回": "← Terug",
  "Back": "Terug",
  "Frame rate is measured from real frame times. Press F3 while riding for the hitch panel: the last 180 frames plus every long frame's cause.":
    "De framerate komt uit echte frame-tijden. Druk tijdens het rijden op F3 voor het haperpaneel: de laatste 180 frames en de oorzaak van elk lang frame.",
  "Controls": "Besturing",
  "steer": "sturen",
  "leap (tap three times to fly)": "sprong (drie keer tikken om te vliegen)",
  "Made with": "Gemaakt met",
  "Main menu": "Hoofdmenu",
  "A bicycle ride through The Starry Night, painted by Vincent van Gogh in 1889.": "Een fietstocht door De sterrennacht, in 1889 geschilderd door Vincent van Gogh.",
  "Every rider in a room shares one sky. Sunflowers grow on the road by day, orbs by night; the whole room fills one pool, and the pool turns the hours. Ride what you gather into the steeple and climb the star list.": "Iedere renner in een kamer deelt één hemel. Overdag groeien er zonnebloemen langs de weg, 's nachts bollen; de hele kamer vult één pool en die pool draait de uren. Breng wat je verzamelt naar de torenspits en klim op de sterrenlijst.",
  "No answer from the room server. Is the host still running?": "Geen antwoord van de kamerserver. Draait de host nog?",
  "Close this tab (Ctrl+W) to leave the gallery.": "Sluit dit tabblad (Ctrl+W) om de galerij te verlaten.",
  "Rooms on this Wi‑Fi": "Kamers op deze Wi‑Fi",
  "Refresh": "Vernieuwen",
  "Join selected room": "Deelnemen aan gekozen kamer",
  "Join with code": "Deelnemen met code",
  "Pick a room on the left first.": "Kies eerst een kamer aan de linkerkant.",
  "Behind": "Achter",
  "You are the host. Drag the hour to move the sun for everyone.": "Jij bent de host. Sleep het uur om de zon voor iedereen te verplaatsen.",
  "No room yet: the sun moves on its own, or drag to set it.": "Nog geen kamer: de zon loopt vanzelf, of sleep om hem in te stellen.",  "Open": "Open",
  "How joining works": "Zo werkt joinen",
  "Room codes are 4–12 characters. The host sends you one; type it here.":
    "Kamercodes zijn 4–12 tekens. De host stuurt je er een; vul hem hier in.",
  "On the same Wi‑Fi the room shows up in the list on the left — no code needed.":
    "Op hetzelfde Wi‑Fi verschijnt de kamer in de lijst links — geen code nodig.",
  "16 riders per room, one colour each. The board only shows colours still free.":
    "16 renners per kamer, ieder een eigen kleur. Het palet toont alleen vrije kleuren.",
  "Before you ride": "Voor je gaat rijden",
  "Every ride starts at night, 22:30. The street grows light orbs; 1000 of them and the sky turns morning.":
    "Elke rit begint om 22:30 in de nacht. De straat laat lichtbollen groeien; bij 1000 wordt de lucht ochtend.",
  "Public rooms show up on this Wi‑Fi. Turn it off and the room stays off the list with a single seat.":
    "Openbare kamers staan op dit Wi‑Fi. Zet je het uit, dan blijft de kamer buiten de lijst met één stoel.",
};
const CN2KEY = new Map();
const TW2KEY = new Map();
const NL2KEY = new Map();
const KEYNORM = new Map();
for (const [key, value] of Object.entries(DICT)) {
  KEYNORM.set(norm(key), key);
  CN2KEY.set(norm(value.cn), key);
  TW2KEY.set(norm(value.tw), key);
}
for (const [key, value] of Object.entries(NL)) {
  NL2KEY.set(norm(value), key);
}

/** 带数字/名字的句子。只做正向翻译；语言切回英文时，旧的一条提示可能保留原语言，下一次刷新就被覆盖。 */
const PATTERNS = [
  {
    re: /^Room ([A-Z0-9]+) — share it, or tap the code to copy$/u,
    cn: (m) => `房间码 ${m[1]}——分享给朋友，或点按房间码复制`,
    tw: (m) => `房間碼 ${m[1]}——分享給朋友，或點按房間碼複製`,
    nl: (m) => `Kamer ${m[1]} — deel hem, of tik op de code om te kopiëren`,
  },
  {
    re: /^(.+) rider stole ([\d,]+) stars — bump them back!$/u,
    cn: (m) => `${tr(m[1])}骑手偷走了 ${m[2]} 颗星——撞回来！`,
    tw: (m) => `${tr(m[1])}騎手偷走了 ${m[2]} 顆星——撞回來！`,
    nl: (m) => `${tr(m[1])} renner stal ${m[2]} sterren — ram ze terug!`,
  },
  {
    re: /^You stole ([\d,]+) stars from (.+) rider$/u,
    cn: (m) => `你从${tr(m[2])}骑手那里抢走了 ${m[1]} 颗星`,
    tw: (m) => `你從${tr(m[2])}騎手那裡搶走了 ${m[1]} 顆星`,
    nl: (m) => `Je stal ${m[1]} sterren van ${tr(m[2])} renner`,
  },
  {
    re: /^To (.+) — follow the orbs$/u,
    cn: (m) => `前往${tr(m[1])}——跟着光球`,
    tw: (m) => `前往${tr(m[1])}——跟著光球`,
    nl: (m) => `Naar ${tr(m[1])} — volg de bollen`,
  },
  {
    re: /^To (.+) — follow the sunflowers$/u,
    cn: (m) => `前往${tr(m[1])}——跟着向日葵`,
    tw: (m) => `前往${tr(m[1])}——跟著向日葵`,
    nl: (m) => `Naar ${tr(m[1])} — volg de zonnebloemen`,
  },
  {
    re: /^Next: (.+) — carry your orbs there$/u,
    cn: (m) => `下一站：${tr(m[1])}——把光球送到那里`,
    tw: (m) => `下一站：${tr(m[1])}——把光球送到那裡`,
    nl: (m) => `Volgende: ${tr(m[1])} — breng je bollen daarheen`,
  },
  {
    re: /^Next: (.+) — carry your sunflowers there$/u,
    cn: (m) => `下一站：${tr(m[1])}——把向日葵送到那里`,
    tw: (m) => `下一站：${tr(m[1])}——把向日葵送到那裡`,
    nl: (m) => `Volgende: ${tr(m[1])} — breng je zonnebloemen daarheen`,
  },
  {
    re: /^Dusk — ([\d,]+) sunflowers gathered$/u,
    cn: (m) => `黄昏降临——已攒下 ${m[1]} 朵向日葵`,
    tw: (m) => `黃昏降臨——已攢下 ${m[1]} 朵向日葵`,
    nl: (m) => `Schemering — ${m[1]} zonnebloemen verzameld`,
  },
  {
    re: /^Dawn — ([\d,]+) orbs gathered$/u,
    cn: (m) => `黎明降临——已攒下 ${m[1]} 颗光球`,
    tw: (m) => `黎明降臨——已攢下 ${m[1]} 顆光球`,
    nl: (m) => `Dageraad — ${m[1]} bollen verzameld`,
  },
  {
    re: /^Night falls — the lamps come on and orbs grow on the roads$/u,
    cn: () => `夜幕降临——灯亮了，路上开始长光球`,
    tw: () => `夜幕降臨——燈亮了，路上開始長光球`,
    nl: () => `De nacht valt — de lampen gaan aan en er groeien bollen op de wegen`,
  },
  {
    re: /^Day breaks — the lamps go out and sunflowers grow on the roads$/u,
    cn: () => `天亮了——灯熄了，路上开始长向日葵`,
    tw: () => `天亮了——燈熄了，路上開始長向日葵`,
    nl: () => `De dag breekt aan — de lampen gaan uit en er groeien zonnebloemen op de wegen`,
  },
  {
    re: /^([\d,]+) orbs from (.+) — carry them to a steeple$/u,
    cn: (m) => `${m[1]} 颗光球来自${tr(m[2])}——把它们送到尖顶`,
    tw: (m) => `${m[1]} 顆光球來自${tr(m[2])}——把它們送到尖頂`,
    nl: (m) => `${m[1]} bollen van ${tr(m[2])} — breng ze naar een torenspits`,
  },
  {
    re: /^top score ([\d,]+)$/u,
    cn: (m) => `最高分 ${m[1]}`,
    tw: (m) => `最高分 ${m[1]}`,
    nl: (m) => `beste score ${m[1]}`,
  },
  {
    re: /^([\d,]+) riders on the board$/u,
    cn: (m) => `榜上共 ${m[1]} 位骑手`,
    tw: (m) => `榜上共 ${m[1]} 位騎手`,
    nl: (m) => `${m[1]} renners op het bord`,
  },
  {
    re: /^Your best here: ([\d,]+)$/u,
    cn: (m) => `这里的最高分：${m[1]}`,
    tw: (m) => `這裡的最高分：${m[1]}`,
    nl: (m) => `Je beste hier: ${m[1]}`,
  },
  {
    re: /^([\d,]+) orbs go back to the town with you$/u,
    cn: (m) => `${m[1]} 颗光球会随你回到小镇`,
    tw: (m) => `${m[1]} 顆光球會隨你回到小鎮`,
    nl: (m) => `${m[1]} bollen gaan met je mee terug`,
  },
  {
    re: /^server: ([\d]+)\/([\d]+) players · ([\d]+) B state$/u,
    cn: (m) => `服务器：${m[1]}/${m[2]} 人 · ${m[3]} B 状态`,
    tw: (m) => `伺服器：${m[1]}/${m[2]} 人 · ${m[3]} B 狀態`,
    nl: (m) => `server: ${m[1]}/${m[2]} spelers · ${m[3]} B status`,
  },
  {
    re: /^Nearby rooms: (.+)$/u,
    cn: (m) => `附近的房间：${m[1]}`,
    tw: (m) => `附近的房間：${m[1]}`,
    nl: (m) => `Kamers in de buurt: ${m[1]}`,
  },
  {
    re: /^(.+) — all three prisms\s+\+400$/u,
    cn: (m) => `${tr(m[1])}——三块棱镜全部击碎  +400`,
    tw: (m) => `${tr(m[1])}——三塊稜鏡全部擊碎  +400`,
    nl: (m) => `${tr(m[1])} — alle drie prisma's  +400`,
  },
  {
    re: /^(.+) — found\s+\+150$/u,
    cn: (m) => `${tr(m[1])}——已发现  +150`,
    tw: (m) => `${tr(m[1])}——已發現  +150`,
    nl: (m) => `${tr(m[1])} — gevonden  +150`,
  },
  {
    re: /^(.+) — interior course unlocked$/u,
    cn: (m) => `${tr(m[1])}——室内路线已解锁`,
    tw: (m) => `${tr(m[1])}——室內路線已解鎖`,
    nl: (m) => `${tr(m[1])} — binnenbaan ontgrendeld`,
  },
  {
    re: /^(.+) cleared\s+\+300$/u,
    cn: (m) => `${tr(m[1])} 已通关  +300`,
    tw: (m) => `${tr(m[1])} 已通關  +300`,
    nl: (m) => `${tr(m[1])} voltooid  +300`,
  },
  {
    re: /^A prism\s+\+(\d+)$/u,
    cn: (m) => `一块棱镜  +${m[1]}`,
    tw: (m) => `一塊稜鏡  +${m[1]}`,
    nl: (m) => `Een prisma  +${m[1]}`,
  },
  {
    // 提示句里的地名：`the steeple of Nova` 这种由代码拼出来的短语，
    // 先让它整句可译，再让外层 `To … — follow the …` 拿到中文地名。
    re: /^the steeple of (.+)$/u,
    cn: (m) => `${tr(m[1])}的尖顶`,
    tw: (m) => `${tr(m[1])}的尖頂`,
    nl: (m) => `de torenspits van ${tr(m[1])}`,
  },
  {
    re: /^Room code ([A-Z0-9]{4,12})$/u,
    cn: (m) => `房间码 ${m[1]}`,
    tw: (m) => `房間碼 ${m[1]}`,
    nl: (m) => `Kamercode ${m[1]}`,
  },
  {
    re: /^(.+) — ([\d,]+) stars$/u,
    cn: (m) => `${m[1]}——${m[2]} 颗星`,
    tw: (m) => `${m[1]}——${m[2]} 顆星`,
    nl: (m) => `${m[1]} — ${m[2]} sterren`,
  },
  {
    re: /^([\d,]+) delivered to (.+)$/u,
    cn: (m) => `${m[1]} 颗已送达${tr(m[2])}`,
    tw: (m) => `${m[1]} 顆已送達${tr(m[2])}`,
    nl: (m) => `${m[1]} afgeleverd bij ${tr(m[2])}`,
  },
  {
    re: /^talk to (.+)$/u,
    cn: (m) => `和${tr(m[1])}聊天`,
    tw: (m) => `和${tr(m[1])}聊天`,
    nl: (m) => `praat met ${tr(m[1])}`,
  },
  {
    re: /^Posted — number ([\d,]+) on the board with ([\d,]+) stars\.$/u,
    cn: (m) => `已提交——榜上第 ${m[1]} 名，${m[2]} 颗星。`,
    tw: (m) => `已提交——榜上第 ${m[1]} 名，${m[2]} 顆星。`,
    nl: (m) => `Gepost — nummer ${m[1]} op het bord met ${m[2]} sterren.`,
  },
  {
    re: /^Posted\. Your best stays ([\d,]+) — number ([\d,]+) on the board\.$/u,
    cn: (m) => `已提交。你的最高纪录仍是 ${m[1]}，榜上第 ${m[2]} 名。`,
    tw: (m) => `已提交。你的最高紀錄仍是 ${m[1]}，榜上第 ${m[2]} 名。`,
    nl: (m) => `Gepost. Je beste blijft ${m[1]} — nummer ${m[2]} op het bord.`,
  },
];

function translateCore(source) {
  const key = KEYNORM.get(source) || CN2KEY.get(source) || TW2KEY.get(source) || NL2KEY.get(source);
  if (key) {
    if (lang === "en") return key;
    return target(DICT[key], key);
  }
  if (lang === "en") return null;
  for (const p of PATTERNS) {
    const m = source.match(p.re);
    if (m) {
      if (lang === "nl") return p.nl ? p.nl(m) : source;
      return lang === "zh-TW" ? p.tw(m) : p.cn(m);
    }
  }
  return null;
}

/** 翻译一段文本；保留首尾空白，避免破坏排版。 */
export function tr(text) {
  const source = String(text ?? "");
  if (!source) return source;
  const lead = (source.match(/^\s*/) || [""])[0];
  const trail = (source.match(/\s*$/) || [""])[0];
  const core = norm(source);
  if (!core) return source;
  const out = translateCore(core);
  return out ? lead + out + trail : source;
}

function shouldSkip(node) {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  return !!el?.closest?.(
    "#bubbles, #tags, #scores-list, #board-list, .dbg-rows, .dbg-snapshot",
  );
}

function translateNode(node) {
  if (!node || node.nodeType !== 3 || shouldSkip(node)) return;
  const next = tr(node.nodeValue);
  if (next !== node.nodeValue) node.nodeValue = next;
}

const ATTRS = ["title", "placeholder", "alt", "aria-label"];

function translateAttrs(el) {
  if (!el || el.nodeType !== 1 || shouldSkip(el)) return;
  for (const name of ATTRS) {
    if (!el.hasAttribute?.(name)) continue;
    const old = el.getAttribute(name);
    const next = tr(old);
    if (next !== old) el.setAttribute(name, next);
  }
}

function walk(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    translateNode(node);
    return;
  }
  if (node.nodeType !== 1) return;
  translateAttrs(node);
  for (const child of node.childNodes) walk(child);
}

function applyDocument() {
  document.documentElement.lang = lang;
  if (document.body) document.body.dataset.lang = lang;
  document.title = tr("Starry Nightrider");
  const description = {
    "zh-CN":
      "骑上自行车，穿行在梵高的《星月夜》里：收集光球，送进尖顶教堂，登上星星排行榜，还能和朋友联机同骑。",
    "zh-TW":
      "騎上腳踏車，穿行在梵谷的《星夜》裡：收集光球，送進尖頂教堂，登上星星排行榜，還能和朋友連線同騎。",
    en:
      "Ride a bicycle through Van Gogh’s The Starry Night with other riders: collect the orbs, carry them to the steeple, and climb the star leaderboard.",
    nl:
      "Rijd met andere renners op de fiets door Van Goghs De sterrennacht: verzamel bollen, breng ze naar de torenspits en klim in het sterrenklassement.",
  }[lang];
  const setMeta = (sel, value, attr = "content") => {
    const el = document.querySelector(sel);
    if (el) el.setAttribute(attr, value);
  };
  setMeta('meta[name="description"]', description);
  setMeta('meta[property="og:title"]', tr("Starry Nightrider"));
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[name="twitter:title"]', tr("Starry Nightrider"));
}

function updateButtons() {
  const short = LANGS.find((l) => l.id === lang)?.short || "简";
  const full = LANGS.find((l) => l.id === lang)?.name || "简体中文";
  const b = document.getElementById("btn-lang");
  if (b) {
    b.textContent = short;
    b.title = `${tr("Language")} · ${full}`;
    b.setAttribute("aria-label", `${tr("Language")} · ${full}`);
  }
  const g = document.getElementById("gallery-lang");
  if (g) {
    g.textContent = full;
    g.title = `${tr("Language")} · ${full}`;
    g.setAttribute("aria-label", `${tr("Language")} · ${full}`);
  }
}

export function currentLang() {
  return lang;
}

export function setLang(next, { persist = true } = {}) {
  if (!VALID.has(next)) return;
  lang = next;
  if (persist) {
    try {
      localStorage.setItem(STORE, lang);
    } catch {}
  }
  applyDocument();
  walk(document.body);
  updateButtons();
  window.dispatchEvent(new CustomEvent("nr:lang", { detail: lang }));
}

export function cycleLang() {
  const i = LANGS.findIndex((l) => l.id === lang);
  setLang(LANGS[(i + 1) % LANGS.length].id);
}

export function initI18n() {
  if (inited) return;
  inited = true;
  const q = new URLSearchParams(location.search).get("lang");
  let saved = "";
  try {
    saved = localStorage.getItem(STORE) || "";
  } catch {}
  lang = VALID.has(q) ? q : VALID.has(saved) ? saved : "zh-CN";

  applyDocument();
  walk(document.body);
  updateButtons();

  document.getElementById("btn-lang")?.addEventListener("click", cycleLang);
  document.getElementById("gallery-lang")?.addEventListener("click", cycleLang);

  const obs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "characterData") translateNode(m.target);
      else if (m.type === "attributes") translateAttrs(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  obs.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

export { LANGS };






