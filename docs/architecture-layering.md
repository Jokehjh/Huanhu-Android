# 幻湖 · 依赖关系与分层解耦梳理

> 扫描基线：`src/` 下全部 `.ts/.tsx`（2792 个文件，11658 条内部 import/export 边）。
> 扫描方式：解析 `import/export ... from` 语句，相对路径与 `@/` 别名解析到 `src` 内绝对路径后按目录聚合。
> 本文只做结构梳理与解耦路线，不代表已改动任何运行时代码。

## 1. 现状体量

| 层 | 目录 | 文件数 | 角色 |
| --- | --- | --- | --- |
| L0 基础 | `types` | 23 | 共享类型、接口契约 |
| L0 基础 | `utils` | 231 | 纯函数、解析、格式化、渲染提示 |
| L0 基础 | `i18n` / `platform` / `nativeBridge` | 8 / 2 / 0 | 文案、平台桥接、原生通道 |
| L1 领域核心 | `library/core` | 129 | 领域模型、controller、contract 端口 |
| L2 服务/状态 | `services` | 283 | 音源、DB、缓存、播放适配 |
| L2 服务/状态 | `stores` | 59 | zustand 状态与持久化 |
| L2 服务/状态 | `hooks` | 82 | 复用逻辑、订阅、控制器封装 |
| L3 模块扩展 | `mods` | 138 | Folium 模块源、市场、运行时挂载 |
| L4 界面套件 | `library/suites` | 210 | grid / bravais / tui 三套界面 |
| L5 装配/UI | `library/app` | 21 | 端口装配、Host、controller 接线 |
| L5 装配/UI | `components` | 1589 | 页面、面板、播放器、可视化组件 |
| — | `dev` / `workers` | 6 / 5 | 调试与后台线程 |

## 2. 目标分层（依赖只允许自底向上）

```
L5 装配/UI   library/app · components · App · bootstrap
              ▲ 依赖
L4 界面套件  library/suites
              ▲ 依赖
L3 模块扩展  mods
              ▲ 依赖
L2 服务/状态 services · stores · hooks
              ▲ 依赖
L1 领域核心  library/core
              ▲ 依赖
L0 基础      types · utils · i18n · platform · nativeBridge
```

硬性边界：
- **L0 不允许**依赖 services/stores/hooks/components/mods。
- **L1 core 只允许**依赖 L0 与自身 contract；业务适配经端口注入，不直连 services。
- **L2 services/stores/hooks 不允许**依赖 components（UI）；对 mods 只允许依赖其 `contract` 类型。
- **L3 mods 不允许**被 L0/L1/L2 反向依赖。
- **L4 suites 不允许**反向依赖 L1 core 内部实现（当前方向正确）。

## 3. 实测目录依赖方向（src 内部，节选关键边）

### 3.1 方向正确的主链路

| 方向 | 条数 | 说明 |
| --- | --- | --- |
| components → types/utils/stores/services | 839 / 693 / 592 / 471 | UI 向下依赖，符合预期 |
| suites → core | 339 | 套件使用核心模型，方向正确 |
| services → types/utils | 205 / 188 | 服务向下依赖，符合预期 |
| utils → types | 150 | 工具使用基础类型，符合预期 |
| hooks → stores/services | 112 / 71 | 逻辑层使用状态与服务，符合预期 |
| app → core | 53 | 装配层使用核心模型，方向正确 |
| **library 内部** | — | 无 core→app/suites、app→suites 的反向依赖，三层方向干净 |

### 3.2 越层 / 反向依赖清单（待解耦）

#### P0 — 跨层状态↔UI 大环（分层违规核心）

状态/逻辑层反向引用组件层，且组件层再引用回状态层，形成跨层环。

| 反向边 | 条数 | 典型文件 |
| --- | --- | --- |
| hooks → components | 33 | `useCommandPaletteContext`、`useAppPreferences`、`useObsBrowserSourcePublisher`、`usePlayerPanelTabShortcut` 等 |
| stores → components | 8 | `useAppViewStore`→`UnifiedPanel`；`usePlaybackStore`→`createCoverUrlResolver`；`useVisualizerSettingsStore`→visualizer registry/tuning |
| components → hooks / components → stores | 110 / 592 | 与上面对向构成环（UI 用 hook/store 本身合法，问题在反向边） |

跨层环代表（去重后）：
- `stores/useAppViewStore ↔ components/UnifiedPanel ↔ panelTab/*`（Fm/Navi/Source/Controls 多条支路）
- `stores/useSettingsModalStore ↔ stores/pinnedCommandPreferences ↔ components/command-palette/types ↔ UnifiedPanel`
- `stores/useSettingsModalStore ↔ utils/settingsAnchorModel`
- `hooks/usePlayerPanelTabShortcut ↔ components/UnifiedPanel`

#### P1 — 低层反向依赖业务/UI

| 反向边 | 条数 | 性质 |
| --- | --- | --- |
| core → services | 32 | core 内 `*.deps.service.ts` / `*.resource.service.ts` 直接装配 services（默认装配器下沉到了核心层） |
| core → stores | 5 | core 读账户/布局/收藏/模式 store |
| core → hooks | 1 | `useLibraryHomeSources`→`usePersonalFmCatalog` |
| utils → services | 32 | 工具层混入业务聚合与诊断装配 |
| utils → stores | 4 | `buildDiagnosticReport`、`settingsAnchorModel` |
| utils → components | 5 | OBS/可视化注册类型被工具引用 |
| utils → mods | 3 | 诊断与 overlay 几何引用模块契约 |
| services → mods | 12 | 服务层引用 Folium 模块源/注册表 |
| stores → mods | 1 | `useDesktopSettingsStore`→`androidModPrefs` |
| types → components | 2 | `types/obsBrowserSource`→visualizer registry/definition |
| types → mods | 1 | `types/remoteControl`→`mods/folium/contract` |

#### P2 — 同层内互引（运行时环，需逐个体检）

- **可视化各模式内部**：sonnet 构件互引、nebbia 场景/笔触互引、lumiere 歌词窗几何/状态互引、machi 运行时/类型互引。
- **bravais 套件**：FocusCardBody↔TileQuickActions、SeamContent↔SeamPoster/AlbumPoster、layer↔wallShape。
- **grid 目录**：GridMap↔GridMapBatchPanel↔GridMapBatchItemList。
- **command-palette**：registry↔search/rankCommands；types↔availability↔surfaces/types。
- **visualizer 定义/注册**：definition↔tuningDefinition↔tuningRegistry↔backgrounds/definition。
- **mods/market**：ModDetailPane↔ModsWorkbench↔ModsSidebar；**mods/folium**：api↔各 service、contract↔sources/contract；**mods/runtime**：status↔FoliumMountHost↔guard/helpers。
- **services 内部**：automix stemGesture↔stems；beatFxSource↔beatFxLive；hifi trackStore↔trackLoad↔trackDriver；cacheRepository↔cacheUsage。
- **utils/lyrics**：parserCore↔types。

## 4. 循环依赖统计

去重后共 **55 个环**，按性质分三类：

| 类别 | 说明 | 运行时风险 | 处置优先级 |
| --- | --- | --- | --- |
| A 类型/定义互引 | TS 编译期擦除，运行时无环（contract↔contract、types↔types、definition↔definition） | 低 | 低，可在阶段一顺手拆 |
| B 同层运行时环 | 主体与辅助构件互相持有工厂/类型，ESM 初始化顺序敏感 | 中 | 阶段二逐个体检 |
| C 跨层大环 | store/hook ↔ components 形成的分层违规环 | 中高 | 阶段三优先消除 |

## 5. 解耦路线（分三阶段，风险递增）

### 阶段一 · 类型归位（低风险，不改运行时）
1. `types` 反向引用的组件/模块类型下沉到 `types` 或独立 contract 文件，切断 `types→components/mods`。
2. 拆分纯类型互引小环（category A）：把被双向引用的共享类型抽到独立文件，双方单向引用。
3. 目录级 import 边界检查已落地为可重复运行的脚本：`node dev/architecture/layer-check.mjs`（报告明细），`npm run layer:check`（存在 error 时退出码 1）。

> 当前基线（脚本扫描）：**error 129 / warn 157**。error 层对分布与第 3.2 节清单一致：
> hooks→components 33、core→services 32、utils→services 32、stores→components 8、core→stores 5、utils→components 5、utils→stores 4、services→components 3、utils→mods 3、types→components 2、core→hooks 1、types→mods 1。
> 验证：esbuild 单文件语法通过；`tsc --noEmit` 受 OOM 限制不能作为门禁，需配合构建产物。

### 阶段二 · 边界清洗（中风险，需逐文件验收）
1. `utils` 中的业务聚合/诊断装配迁出：`buildDiagnosticReport`、`obsWebAppearance`、`obsBrowserSource` 等移到 services 或 app 装配层；`utils` 只留纯函数。
2. `stores/hooks` 对 `components` 的依赖改为：依赖组件暴露的类型/回调端口，或把被引用的 registry/adapter 上移到 L2/L1。
3. `services/stores → mods` 改为只依赖 mods 的 `contract` 类型，不引用注册表/实现。

### 阶段三 · 架构反转（高风险，需分批 + 真机验收）
1. core 的默认装配器（`*.deps.service.ts`）上移到 `library/app`，core 只保留 contract 与纯领域逻辑；core→services/stores/hooks 清零。
2. 消除 category C 跨层大环：`useAppViewStore`/`UnifiedPanel` 等通过事件/回调接口解耦，状态层不持有组件引用。
3. 复核 L4 suites → components（141 条）是否允许，必要时把共享组件抽成 `shared` 层。

## 6. 现状结论

- **library 三层（core/app/suites）结构健康**，方向无反向，是工程里最整齐的一块。
- **主要技术债集中在三处**：core 装配器下沉、utils 业务污染、store/hook 反向 UI。
- **55 个环中约半数为类型互引（低风险）**，真正需要警惕的是 B/C 两类运行时环与跨层大环。
- 工程无单测兜底，`tsc --noEmit` 会 OOM 不能作为门禁；任何解耦改动都需逐文件精确编辑，并以构建产物 + 真机回归验收。
