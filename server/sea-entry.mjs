/** SEA 入口：打包后双击默认打开浏览器。 */
import { main } from "./main.mjs";

main({ defaultOpen: true }).catch((err) => {
  console.error("Nightrider failed to start:", err);
  // 双击运行时窗口会立刻关掉；留一点时间让人看见错误
  setTimeout(() => process.exit(1), 8000);
});
