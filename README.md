# Curve Gallery X — 3D 曲线画廊 + 圣咏星环视觉化器

一个沉浸式 3D 画廊:相机沿 Blender 曲线路径漫游,照片随距离动态聚焦;内置「圣咏星环」影视级音频视觉化器——圣心经文结界中心球、拍点爆发链、七大纪元元素;还有二次元音乐播放器与 MP3↔MP4 联动彩蛋,营造天堂圣咏氛围。

## 功能特性

### 画廊体验
- **曲线漫游**:相机沿 5 条 Blender 曲线路径旅行,照片随距离缩放聚焦与雾化淡出
- **照片微浮动与鼠标视差**:每张照片独立呼吸,近焦照片随鼠标微倾(空间纵深)
- **悬停感应光晕**:鼠标滑过照片时照片柔和微亮(强度克制,不过曝),移开平滑恢复
- **点击光涟漪**:点击画廊空白处扩散金色光环(与深色背景协调)
- **聚焦信息层**:点击照片放大时显示照片序号
- **开场动画**:全自动视觉叙事——「miHoYo」ASCII 字符动画(React Bits ASCIIText 原生化移植,鼠标驱动色相与旋转)→ 赛博故障风「Link Start」按钮(悬停切片抖动、点击爆闪)→ 「技术宅拯救世界」词组点击触发下落(有序 stagger,底部友情提示)→ 「愿此行,终抵群星」逐字弹入 + GlitchText RGB 分裂(React Bits 原生化移植)→ 「世界全剧终,欢迎来到新艾利都」WarpText WebGL 弯曲折射(React Bits 原生化移植)→ 淡出进入画廊;各阶段背景壁纸可配置(颜色/静态图/动态视频),文案集中 config.js 一处修改
- **浩瀚星空银河背景**:React Bits Galaxy-JS-CSS 原生化移植(全屏 GLSL 星空:4 层视差星星、星芒、闪烁、鼠标排斥交互);关闭时切换为深暖灰展厅背景
- **光影双生**:Galaxy 开 = 冷紫银河 / 关 = 深暖灰画廊(照片对比最清晰)
- **图片质量保障**:透明 PNG 自动填充暖白底、IndexedDB 失效引用回退默认图、加载失败中性占位

### 二次元音乐播放器(Visualize 按钮下方)
- **内置 15 首 MP3**:public/music/ 目录自动收录(manifest 机制,放入新 MP3 重启即入列,标题映射 config.js MUSIC_LIBRARY)
- **本地上传**:MP3(≤15MB)存 IndexedDB,追加到播放列表尾部
- **二次元风格 UI**:粉紫渐变半透明面板、可折叠、播放/暂停/上下曲/进度跳转/播放列表弹层
- **外部音乐检测**:仅屏幕捕获源开启静音探针——检测到系统音乐时自动暂停播放器,避免双音源

### MP3↔MP4 联动彩蛋(Visualize 内触发)
- **触发**:播放器播放组合内 MP3 **连续 ≥10 秒**且 Visualize 激活 → 全屏播放对应 MP4(约 2/3 屏幕)
- **组合**:①「牢大」→ 8.mp4 ②「表白」→ 2/4/5.mp4(左中右依次播放,播完停留,右播完同时消失)③「下一站」→ 3.mp4
- **自动组合**:往 public/videos/ 放入「关键词-任意名.mp4」(第一个 `-` 前为关键词),重新 npm run dev/build 即自动成组;多视频自动左中右串联;与显式组合关键词重复时自动合并
- **规则**:彩蛋期间 MP3 暂停,MP4 播完或 × 取消后 MP3 从暂停点续播;MP4 只自动播放一次、无进度条不可拖动;重新播放该 MP3 才再次触发

### 圣咏星环 Visualize 模式(按 V 进入)
- **圣心经文结界中心球**:心跳双相波形(beat = 心跳,收缩 + 舒张过冲)、血管经文网络(Voronoi 晶胞 + 活体经文生长)、光晕层(日冕/星核外溢/冲击波/燃烧扩散)、PMREM 环境反射、各向异性高光、SSS 次表面散射、Reinhard 能量守恒
- **拍点爆发链**:每个节拍触发完整影视级序列——时间定格 → 日冕外爆 + 圣核冲击波 → 全屏光晕闪爆 + 冲击光墙 + 圣光闪电 → 冷光扫过 + 色相扫掠 → FOV 急推 + 过曝白闪 → 指数回弹
- **镜像倒影球**:球体下方倒置影球,神圣对称
- **天使光环涟漪**:3 层光环 + shader 水面波纹 + 沿环流光点
- **能量卫星**:3 颗小光球绕主球公转,带光尾残影(圣光原子)
- **圣光十字环**:2 条正交大环(哥特玫瑰窗),环面十字光斑
- **光阴长河音符**:40 个音符细水流动 + 星座连线 + 光河底带,节拍震颤白闪
- **立体频谱**:双层 64 柱(低频内层暖金 / 高频外层冷青)+ 烛焰,反向旋转
- **全息能量场**:球下极坐标网格,随能量呼吸
- **旋臂光流**:2 条对数螺旋光带(微型银河旋臂)
- **羽毛粒子漩涡**:1500 粒子螺旋流场(星云漩涡)
- **GIF 游走装饰**:Settings 上传最多 2 张 GIF(尺寸滑块 50-200%),画廊模式不可见;Visualize 模式 GIF1 底部左→右、GIF2 右→左,触到屏幕边缘即折返,始终完整可见
- **ACES 电影色调**:仅视觉化模式启用(压高光/提暗部/色彩醇厚),退出恢复
- **内置圣咏音轨**:无音频源时自动播放 WebAudio 合成环境音
- 音频捕获:屏幕音频(优先)→ 麦克风(降级)→ 合成音轨(兜底);外部音乐检测仅屏幕源启用

### 设置与控制
- **底部控制组**:`Galaxy`(星空开关)/ `Boost`(色彩增强:饱和度 ×1.15 + 对比度 ×1.06)/ `Settings`
- **Settings 面板**:品牌标题/副标题、本地图片上传(自动压缩为 WebP dataURL,存 IndexedDB,容量 GB 级)、**开场动画壁纸上传**(4 个阶段各自上传/预览/清除,上传即生效)、**GIF 游走装饰**(上传最多 2 张 + 尺寸滑块)、画质档位(High/Balanced/Smooth)、诊断面板(实时 FPS/渲染错误/存储占用)、配置导出/导入(JSON)
- **音乐播放器**:播放/暂停、上下曲、进度条点击跳转、播放列表(内置 + 上传)、本地上传 MP3(≤15MB)
- **键盘快捷键**:Space 滚动、V 视觉化、1-5 路径、Esc 关闭、方向键切换路径
- **URL 分享**:`?path=0-4&title=自定义标题`
- **首次引导**:首次进入显示操作提示条

## 技术栈

- [Vite](https://vitejs.dev/) — 构建(单文件内联,可 file:// 直接打开)
- [Three.js](https://threejs.org/) — 3D 渲染(InstancedMesh、自定义 ShaderMaterial、EffectComposer + Bloom)
- [GSAP](https://gsap.com/) — 动画(曲线缓动、Observer 滚动、状态机 tween)
- [matter-js](https://brm.io/matter-js/) — 开场文字物理引擎
- [ogl](https://ogl.cool/) — WarpText WebGL 文字弯曲(React Bits 原生化移植)
- Web Audio API — 音频分析(频段/节拍)+ 内置合成音轨 + 外部音乐检测
- [Playwright](https://playwright.dev/) — 回归测试

## 快速开始

```bash
# 安装依赖
npm install

# 开发(热更新)
npm run dev

# 构建(产物为自包含 dist/index.html,双击即可打开)
npm run build

# 预览构建产物
npm run preview

# 回归测试(11 项:加载/交互/视觉化/设置持久化)
npm test
```

## 使用说明

| 操作 | 说明 |
|------|------|
| 滚轮 / Space | 沿曲线路径旅行 |
| 点击照片 | 聚焦放大(× 或 Esc 退出),显示照片序号 |
| 点击空白 | 扩散金色光涟漪 |
| V / Visualize | 进入/退出圣咏星环视觉化器 |
| 1-5 | 切换相机路径 |
| Boost 按钮 | 切换原始 ↔ 增强色彩(饱和度/对比度) |
| Galaxy 按钮 | 星空背景开/关(深暖灰画廊 ↔ 银河夜幕) |
| 音乐播放器 | 播放/暂停/切歌/进度跳转;上传 MP3 追加到列表 |
| 彩蛋 | Visualize 内播放「牢大/表白/下一站」≥10s 触发对应 MP4 |
| Settings | 标题/图片/开场壁纸/GIF/画质/诊断/导入导出 |
| `?path=2&title=MyGallery` | URL 直达路径与标题 |

## 内置音乐扩展(public/music)

```
1. 把 MP3 放入 public/music/ 目录
2. 重新 npm run dev / npm run build(自动扫描生成 manifest.json)
```

播放器自动收录新曲目;若想自定义显示标题,在 config.js `MUSIC_LIBRARY` 添加 `{ title, file }` 映射。

## 彩蛋组合扩展(public/videos)

```
1. 把 MP4 命名为「关键词-任意名.mp4」放入 public/videos/ 目录(如 牢大-新片.mp4)
2. 重新 npm run dev / npm run build(自动扫描生成 manifest.json)
```

播放器播放标题含该关键词的 MP3 ≥10 秒即自动触发彩蛋;多视频自动左中右串联。

## 开场动态壁纸

- 配置语法:`INTRO.stages.*.background` 支持 `video(路径)`(如 `video(videos/bg.mp4)`),autoplay/muted/loop 自动循环,建议 ≤10MB
- Settings 面板「Intro wallpapers」可直接上传视频壁纸(≤10MB),上传优先于配置
- 阶段切换时旧视频自动暂停移除(同时仅一个视频);加载失败自动回退静态背景;`prefers-reduced-motion` 时暂停视频保留首帧

## 性能设计

- **实例化渲染**:500 照片平面 + 阴影层合并为按纹理分组的 InstancedMesh,per-instance opacity 自定义 shader
- **画质档位**:
  - High:DPR 2.0 + Bloom 全分辨率(30fps 才降级)
  - Balanced:DPR 2.0 + Bloom 半分辨率(默认,45fps 降级)
  - Smooth:DPR 1.25 + 粒子减半(25fps 恢复)
- **动态 DPR**:帧率持续过低自动降渲染分辨率,恢复后还原
- **球体降面数**:中心球体 368k → 12.5k 三角形(-97%),片元噪声减半——影视级增强的同时 GPU 负载大幅下降
- **减弱动态**:`prefers-reduced-motion` 时粒子减半、时间定格关闭、音符残影关闭

## 项目结构

```
src/
├── main.js            # 装配入口(画质/色彩/星空恢复、URL 参数、鼠标/悬停)
├── config.js          # 全局配置(尺寸/相机/背景/INTRO/音乐库/彩蛋/圣心等单一来源)
├── core/
│   ├── animate.js     # 主渲染循环(拍点爆发链/画廊/缩放/视觉化分支 + 帧率监控)
│   ├── scene.js       # 场景与相机(挂载 Galaxy 星空)
│   ├── renderer.js    # 渲染器 + Bloom + 画质档位
│   ├── galaxy.js      # Galaxy 星空背景(GLSL 移植)
│   └── state.js       # 共享状态单例
├── gallery/
│   ├── planes.js      # 逻辑平面代理 + InstancedMesh 实例渲染(悬停光晕/微浮动)
│   ├── curve.js       # 曲线构建与路径帧
│   ├── focus.js       # 聚焦缩放与种子平面
│   └── textures.js    # 纹理加载(失败中性占位)
├── intro/             # 开场动画(ASCIIText/GlitchText/WarpText 移植 + FallingText 物理 + 流程编排)
│   ├── intro.js        # 阶段编排(ASCII → Link Start → 下落 → 双文字阶段 → 画廊)
│   ├── ascii-text.js   # ASCIIText 原生化移植(Three.js + ASCII 过滤)
│   ├── falling-text.js # FallingText 物理下落(matter-js,点击触发/有序 stagger)
│   └── warp-text.js    # WarpText 原生化移植(ogl WebGL 文字弯曲)
├── visualizer/        # 圣咏星环(圣心球体/音符/频谱/卫星/十字环/旋臂/能量场/冲击元素)
│   └── shaders/       # GLSL shader(圣心心跳/经文网络/光晕/色散/日冕/裂缝/涟漪/流光)
├── audio/             # 音频捕获(源类型标记)/ 频段分析 / 节拍检测 / 合成音轨
├── player/
│   ├── music-player.js # 二次元音乐播放器(内置 + 上传 + 外部音乐检测)
│   └── easter-egg.js   # MP3↔MP4 联动彩蛋(触发/编排/取消/防重触发)
├── settings/          # 设置面板(上传/GIF/画质/诊断/导入导出) + IndexedDB 存储
└── interactions/      # 滚动/键盘/缩放/视觉化模式切换/涟漪/光标

scripts/
├── gen-music-manifest.mjs  # 扫描 public/music 自动生成 manifest.json(predev/prebuild 前置)
└── gen-video-manifest.mjs  # 扫描 public/videos 自动生成 manifest.json(彩蛋自动组合用)
```

## 配置参考(config.js)

| 配置 | 默认 | 说明 |
|------|------|------|
| `GALLERY.TOTAL` | 500 | 照片平面数量 |
| `GALLERY.SIZE_RANGE` | [0.14, 0.3] | 照片尺寸范围(世界单位) |
| `CAMERA.MAX_SCALE` | 10 | 近焦最大放大倍数 |
| `CAMERA.FOCUS_DIST` | 6.0 | 聚焦区距离 |
| `COLORS.BACKGROUND` | 0x2e2a26 | 深暖灰画廊背景(Galaxy 关闭时) |
| `GALLERY.SCALE` | 16 | 曲线缩放 |
| `INTRO.fallingText` | 技术宅拯救世界 | 开场下落词组(按空格拆分) |
| `INTRO.fallingGroups` / `fallingStagger` | 技术宅/拯救/世界 / 500 | 词组粘合掉落 + 有序 stagger(ms) |
| `INTRO.fallingStartOnClick` | true | 点击交互:true = 字符悬浮,点击后掉落 |
| `INTRO.hintText` | 毒瘾发作:哒哒哒哒哒,好想玩原神 | 底部友情提示文案 |
| `INTRO.msg1Text` / `msg2Text` | 愿此行,终抵群星 / 世界全剧终,欢迎来到新艾利都 | 两个文字阶段文案(GlitchText / WarpText 效果) |
| `INTRO.fallingHold` / `msg1Hold` / `msg2Hold` | 3500 / 3500 / 3500 | 各阶段停留时长(ms,点击后计时) |
| `INTRO.stages.*.background` | #000000 / url(img/...) | 各阶段背景壁纸(颜色或图片 URL,正斜杠路径) |
| `INTRO.ascii.*` | text: miHoYo | ASCII 标题阶段参数(文字/字号/波动) |
| `INTRO.linkStart.label` | Link Start | 按钮文案 |
| `MUSIC_LIBRARY` | 15 首 | 内置音乐标题映射(public/music/music-NN.mp3) |
| `EASTER_EGGS` | 3 组 | MP3↔MP4 彩蛋组合(match 关键词 + videos 列表 + lcr 布局) |
| `EASTER_TRIGGER_SECONDS` | 10 | 彩蛋触发秒数 |
| `SPHERE_HEART` | — | 圣心经文结界参数(血管尺度/血流速度/节点辉光/生长速率) |
| `INTRO.stages.*.background`(动态) | `video(路径)` | 阶段视频壁纸(muted/loop/≤10MB,失败回退静态) |

## 致谢

- 开场动画:[React Bits FallingText](https://reactbits.dev/)、[React Bits ASCIIText](https://reactbits.dev/)、[React Bits GlitchText](https://reactbits.dev/)、[React Bits WarpText](https://reactbits.dev/) (原生化移植)
- 星空背景:[React Bits Galaxy](https://reactbits.dev/) (原生化移植)

## License

[MIT](LICENSE)
