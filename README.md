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

直接在浏览器打开 `index.html`（入口路由页），再选择进入：

- `calc-add-sub-10.html`：10 以内加减法训练（A/B/C 三关）
- `calc-add-sub-100.html`：100 以内加减法训练（每轮答对 10 题）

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
- Gradle 构建时会自动把 `index.html`、`calc-add-sub-10.html`、`calc-add-sub-100.html`、`index.css`、`app.js`、`styles.css`、`app-100.js`、`styles-100.css`、`img/`、`sound/`、`video/` 一并复制到 Spring Boot 应用的静态资源目录中
- 如需使用本机 Gradle，可直接运行 `/opt/homebrew/bin/gradle bootRun`
- 浏览器训练记录仍保存在各自设备的 `localStorage` 中，不会跨设备同步

## 资源准备（重要）

为避免法务风险，仓库不含人物图片，请在项目根目录准备：

- `img/left.png`（进度条左侧移动人物）
- `img/right.png`（进度条右侧固定人物）

目录示例：

```text
baby-calc/
  index.html            # 入口路由页
  index.css
  calc-add-sub-10.html  # 10 以内加减法
  calc-add-sub-100.html # 100 以内加减法
  styles.css
  app.js
  styles-100.css
  app-100.js
  img/
    left.png
    right.png
  video/
    jiesuan_1.mp4 ...   # 奖励片段（两个页面共用，1~40）
```

## 主要文件

- `index.html`：入口路由页，选择进入 10 以内 / 100 以内训练
- `index.css`：入口页样式
- `calc-add-sub-10.html`：10 以内加减法训练的页面结构与各类浮层锚点
- `calc-add-sub-100.html`：100 以内加减法页面（标题区 / 题目区 / 输入区三段布局）
- `styles.css`：视觉样式、动画与响应式布局
- `styles-100.css`：100 以内页面的三段布局、轮次圆点与动画浮层
- `app.js`：10 以内页面的状态机、出题、帮助、计时、奖励与本地持久化
- `app-100.js`：100 以内页面的轮次流程、出题、判定与动画片进度记录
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

## 100 以内页面（calc-add-sub-100.html）

- 布局：标题区 / 题目区 / 输入区，自上而下；没有倒计时、没有每题时长设置
- 输入区为计算器键盘：左侧 7 8 9 / 4 5 6 / 1 2 3 / 宽 0，右侧一列“删除 / 提交 / 下一题”
- 每轮要**答对 10 道题**才算完成，加的减的、进位退位完全随机；相邻题与同轮内不重复
- 答错：显示正确答案，但进度不推进，也不换题号；点「换一题」会在**当前位置重新出一道新题**（原题不会重复出现）
- 答对满 10 道：全屏**连播 3 段**动画片（每段约 10 秒，合计约 30 秒；无进度条、无音量控制、不可跳过），第 3 段播完后立即进入下一轮
- 圆点表示已答对的题数；答错时当前圆点临时变红，点「换一题」后恢复空心
- 动画片素材命名：`video/jiesuan_1.mp4` ... `video/jiesuan_40.mp4`，与 10 以内页面共用同一个素材池；数量由 `app-100.js` 里的 `REWARD_CLIP_COUNT` 控制
- 播放进度记录在 cookie `bc100_reward_next`，存的是“下一次要播的编号”；每播完一段推进一格，一轮连播 3 段就是推进 3 格，循环 1 → 40 → 1；某段文件缺失时自动跳过该段，其余段落照常播放
- 标题区「动画进度」按钮可手动改下一段编号（浮层里只能填数字，范围 1 ~ `REWARD_CLIP_COUNT`，保存后立即生效，关闭浮层不会改变任何进度）
- `file://` 直接打开时浏览器不写入 cookie，此时自动回落到 `localStorage` 的同名键；换端口会因 cookie 隔离从 1 重新开始
- 音效规则（**默认开启**，可用右上角按钮关闭）：题目出现后 10 秒内答对播放 `sound/unbelievable.wav`，超过 10 秒答对播放 `sound/right.wav`，答错播放 `sound/error.wav`；计时从题目显示那一刻开始，答错后点“下一题”会重新计时
- 快答奖励：10 秒内答对时，题目区右上角弹出 😄 徽标，1.5 秒后自动消失（与 10 以内页面一致；慢答对与答错不弹）
- 音效开关状态存在 `baby_calc_100_settings_v1`，手动关过之后下次打开保持关闭

生成奖励片段的命令（从 00:00:21 起至 00:06:55，共 394 秒，每 10 秒一段 → 39 段完整 + 1 段 4 秒）：

```bash
ffmpeg -ss 00:00:21 -t 394 -i "079.mkv" \
  -map 0:v:0 -map 0:a:1 \
  -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p \
  -force_key_frames "expr:gte(t,n_forced*10)" \
  -c:a aac -b:a 128k -ac 2 \
  -f segment -segment_time 10 -segment_start_number 1 -reset_timestamps 1 \
  "video/jiesuan_%d.mp4"
```

- 源文件有 4 条音轨（chi / eng / chi / fre），`-map 0:a:1` 取**英语轨**；要换国语轨改成 `0:a:0`
- 源视频为 720×480，不缩放直接重编，避免无谓拉伸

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
