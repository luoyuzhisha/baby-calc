# Baby Calc H5

面向 4 岁儿童的加减法训练 H5，采用低压节奏与关卡激励。

## 当前功能

- 关卡训练：A 热身关（10加） -> B 主训练关（10减+20加） -> C 挑战关（20减）
- 过关规则：A/B 关需题数达标且正确率 >= 80% 才进入下一关，未达标直接结算
- 时间软上限：不中断当前题，达到软上限后本题做完再触发本关结束判定
- 云朵软计时：绿色/中间/红色状态，数字倒计时仅作为家长参考
- 小挑战精灵台词：在关卡切换、挑战插入、恢复模式时解释变化
- 简化帮助：每题最多 1 次帮助（自动拆分文字提示 + 二选一）
- 温和抗拒检测：无操作时长达到“每题时长”后先询问，连续触发才进入恢复题
- 奖励动画：A/B/C 奖励弹窗支持右上角模式切换
  - `动画`：播放 `video/jiesuan_{num}.mp4`
  - `动图`：播放 `img/jiesuan_{num}.gif`
  - 文件名逻辑一致（`num=1..12`），可点击跳过
- 结算烟花：结算弹窗出现时自动播放
- 本地 7 天画像：用于 20 减挑战解锁判断（当日不回锁）
- 音效开关（默认关闭）与全屏按钮

## 快速运行

### 方式 1：直接打开静态页面

直接在浏览器打开 `index.html`。

### 方式 2：使用 Spring Boot 启动

项目已支持作为 Spring Boot + Gradle 静态站点运行。

默认配置：

- 监听地址：`0.0.0.0`
- 端口：`8080`

启动后可通过以下地址访问：

- 本机访问：`http://localhost:8080/baby-calc/`
- 局域网其他机器访问：`http://服务器IP:8080/baby-calc/`

推荐启动方式：

```bash
./gradlew bootRun
```

或打包后运行：

```bash
./gradlew bootJar
java -jar build/libs/baby-calc-0.0.1-SNAPSHOT.jar
```

说明：

- 现有前端静态资源保留在项目根目录
- Gradle 构建时会自动把 `index.html`、`app.js`、`styles.css`、`img/`、`sound/`、`video/` 一并复制到 Spring Boot 应用的静态资源目录中
- 如需使用本机 Gradle，可直接运行 `/opt/homebrew/bin/gradle bootRun`
- 浏览器训练记录仍保存在各自设备的 `localStorage` 中，不会跨设备同步

## 资源准备（重要）

为避免法务风险，仓库不含人物图片，请在项目根目录准备：

- `img/left.png`（进度条左侧移动人物）
- `img/right.png`（进度条右侧固定人物）

目录示例：

```text
baby-calc/
  index.html
  styles.css
  app.js
  img/
    left.png
    right.png
```

## 主要文件

- `index.html`：页面结构与各类浮层锚点
- `styles.css`：视觉样式、动画与响应式布局
- `app.js`：状态机、出题、帮助、计时、奖励与本地持久化
- `build.gradle`：Spring Boot / Gradle 构建配置
- `settings.gradle`：Gradle 项目名称配置
- `src/main/java/com/babycalc/BabyCalcApplication.java`：Spring Boot 启动入口
- `src/main/resources/application.properties`：服务监听地址与端口配置

## 行为说明

- C 挑战关（20减）默认锁定；满足近 7 天条件后解锁
- 解锁条件：最近 2 次 10减正确率 >= 80%，最近 1 次 20加正确率 >= 70%，且无明显抗拒
- 检测到疑似抗拒时先温和询问；连续触发才进入恢复题（10加、10加、10减）
- 奖励弹窗默认约 30 秒，可点“跳过动画”立即继续
- 奖励动画模式会记住上次选择（默认 `动画`）
- 若本地缺少对应资源（`video/jiesuan_*.mp4` 或 `img/jiesuan_*.gif`），奖励媒体区域会自动隐藏，但流程会继续

## SRT 批量替换脚本

脚本路径：

```text
scripts/replace_srt_font_color.sh
```

用途：递归遍历目录中的 `.srt` 文件，将严格匹配的 `<字体颜色=` 替换为 `<font color=`。

执行示例：

```bash
./scripts/replace_srt_font_color.sh
./scripts/replace_srt_font_color.sh /path/to/srt-dir
```
