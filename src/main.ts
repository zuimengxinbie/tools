/**
 * 应用启动入口
 *
 * @description
 * Vue3 应用初始化，包括样式、插件、配置的加载
 */

import { createApp } from "vue";
import App from "./App.vue";

// ===== 样式导入 =====
import "element-plus/dist/index.css";
import "element-plus/theme-chalk/dark/css-vars.css";
import "@/styles/index.scss";
import "uno.css";
import "animate.css";

// ===== 核心配置 =====
import { setupDirective } from "@/directives";
import { setupI18n } from "@/lang";
import { setupRouter } from "@/router";
import { setupStore } from "@/stores";

// ===== 全局组件 =====
import * as ElementPlusIcons from "@element-plus/icons-vue";

// ===== 路由守卫 =====
import { setupPermissionGuard } from "@/router/guards/permission";

// ===== 业务服务 =====
import { setupSse } from "@/composables";

// 创建 Vue 应用实例
const app = createApp(App);

// 核心配置
setupDirective(app);
setupRouter(app);
setupStore(app);
setupI18n(app);

// 全局组件（Element Plus 图标）
Object.entries(ElementPlusIcons).forEach(([name, comp]) => app.component(name, comp));

// 路由守卫
setupPermissionGuard();

// SSE 初始化
setupSse();

// 挂载应用
app.mount("#app");
