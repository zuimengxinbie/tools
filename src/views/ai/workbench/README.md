# 研发工作台

运行 `pnpm dev`，使用 localhost 访问「工作提效 → 研发工作台」。本地接口只接受回环地址的同源请求。生产构建和静态预览不提供该接口。

## 日常用法

1. 在 `D:\work\task\需求编号` 下维护 Markdown。页面按文档最近修改时间排序，支持按编号和文档名搜索，最多读取需求目录下两层子目录中的文件名和时间。
2. 在 `D:\gitLab\act\tc-trip-fe-activity` 切换分支。若分支包含的数字串只匹配一个需求，打开页面时会自动定位。工作中切换分支后，可点击「定位」跳转。未匹配时只提供需求分析。
3. 选择主文档，核对改动后复制提示词。话术引用本地路径，需要在能读取这些路径的环境中使用。文件列表只代表当前仓库状态，可能包含无关改动。
4. 本地基线为 origin/master。工作台不执行 fetch、切换分支、暂存或提交。已提交使用三点比较，暂存、未暂存和未跟踪单独统计。一个文件可落在多组，总数按路径去重。

## 建议阅读顺序

- `dev/workbench.ts` 的 scanTasks 和 workbenchPlugin 展示目录扫描、Chokidar 缓存失效及服务关闭时清理监听。缓存只在内存中，手动刷新强制重扫。
- 同文件的 createClient 和 readRepository 展示 Git 调用。默认可直接用 Git CLI。网络可用时在项目根目录运行 `pnpm add -D simple-git` 并重启开发服务，即可使用 Simple Git 的 raw 方法，查看仓库路径旁的驱动标记确认。两种方式都依赖本机 Git。
- `src/api/ai/workbench.ts` 定义接口。页面可见且处于活动状态时每 10 秒请求一次，页面离开后停止轮询。
- `src/views/ai/workbench/index.vue` 负责分支匹配、选择主文档及预览，复用 `assistant/workPrompts.ts` 的话术。

如需更换路径，可以在本机环境中设置 WORKBENCH_TASK_ROOT 和 WORKBENCH_REPO，使用绝对路径并重启开发服务。接口不接受浏览器提交的目录或 Git 命令。
