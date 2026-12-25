# Xiangyu API Skill

电商 API Skill 包。安装到支持 Skill/Agent 扩展的 AI 应用后，AI 可以通过统一脚本调用开放 API，完成商品详情页解析、商品素材提取、详情页复刻、图片生成与视频生成。

## 能力范围

- 解析淘宝、天猫、小红书、亚马逊商品链接
- 提取商品标题、价格、店铺、来源链接等基础信息
- 提取详情图、主图与模板图
- 上传本地商品图并作为用户自有商品素材
- 基于目标商品模板图生成复刻图
- 返回 `replicaImages`、`templateImages`、`detailImages`、`mainImages` 等结构化结果
- 文生图、参考图生图
- 文生视频、首尾帧或参考图生视频
- 统一管理 API Base URL、API Key、鉴权与错误语义

适合用于：

- 电商详情页快速复刻
- 商品图素材采集
- 商品主图/详情图生成工作流
- AI Agent 电商自动化链路
- 商品宣传图、短视频素材生成

## 项目结构

```text
xiangyu-api-skill/
├── SKILL.md                 # Skill 说明与触发规则
├── README.md                # 项目说明
├── config.json.example      # 配置模板
├── scripts/
│   └── call.mjs             # 统一 API 调用脚本
└── assets/                  # 可选演示素材与使用截图
```

`config.json` 是本地配置文件，可能包含 API Key，不建议提交到仓库。

## 安装

将本目录复制到 AI 应用可读取的 skills 目录中即可。不同应用的目录名称可能不同，请以对应应用文档为准。

示例：

```bash
mkdir -p ~/.codex/skills
cp -R ./xiangyu-api-skill ~/.codex/skills/xiangyu-api
```

核心要求是 AI 能读取 `SKILL.md`，并能执行 `scripts/call.mjs`。

## 配置

复制配置模板：

```bash
cp config.json.example config.json
```

编辑 `config.json`：

```json
{
  "apiBaseUrl": "https://lluban.com",
  "apiKey": "your-api-key"
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `apiBaseUrl` | API 地址，默认 `https://lluban.com`，不要以 `/` 结尾 |
| `apiKey` | 控制台或服务方提供的 API Key |

也可以通过环境变量配置：

```bash
export XIANGYU_API_BASE_URL="https://lluban.com"
export XIANGYU_API_KEY="your-api-key"
```

配置优先级：

```text
CLI 参数 > config.json > 环境变量
```

## 在 AI 应用中使用

安装并配置完成后，可以在 AI 应用里直接描述任务，例如：

```text
帮我复刻这个淘宝商品详情页：https://item.taobao.com/item.htm?id=...
```

```text
解析这个小红书商品图链接，提取详情图和主图。
```

```text
用我本地的商品图 ./my-product.png，参考这个亚马逊商品详情页生成复刻图：
https://www.amazon.com/dp/ASIN
```

触发商品详情页复刻、淘宝/天猫/小红书/亚马逊商品解析、电商素材提取等任务时，AI 应使用本 skill 的统一脚本，而不是绕过脚本直接请求后端接口。

## 演示素材

`assets/` 目录提供了可直接用于 README、Skill 演示和手动验收的图片：

| 文件 | 用途 |
| --- | --- |
| `project.pic.jpg` | 在画布项目页进入个人主页的操作截图 |
| `project1.pic.jpg` | 在个人主页创建并复制 API Key 的操作截图，截图中的 Key 已打码 |
| `13681777465573_.pic_hd.jpg` | 复刻完成后的长图预览截图 |
| `161777467802_.pic.jpg` | 带产品图 URL 和目标淘宝链接的对话示例截图 |
| `181777468583_.pic.jpg` | 只提供目标淘宝链接与产品图 URL 的完整复刻指令示例截图 |
| `191777469286_.pic.jpg` | 女装短袖 T 恤详情页模板素材示例 |
| `201777469287_.pic.jpg` | 女装连衣裙详情页模板素材示例 |
| `211777469287_.pic.jpg` | 女装活动/优惠详情页模板素材示例 |

其中 `191777469286_.pic.jpg`、`201777469287_.pic.jpg`、`211777469287_.pic.jpg` 适合作为 `--productImageFile` 的本地商品图输入，用于验证“上传本地素材后生成复刻图”的完整流程。

## CLI 调用

基础调用：

```bash
node scripts/call.mjs \
  --endpoint replica \
  --payload '{"url":"https://item.taobao.com/item.htm?id=...","imageGroup":"detail"}'
```

使用 payload 文件：

```bash
node scripts/call.mjs \
  --endpoint replica \
  --payloadFile ./payload.json
```

传入本地商品图，脚本会先上传图片，再把返回 URL 写入 `productImageUrls`：

```bash
node scripts/call.mjs \
  --endpoint replica \
  --payload '{"url":"https://item.taobao.com/item.htm?id=...","imageGroup":"detail"}' \
  --productImageFile ./my-product.png
```

使用仓库内演示素材：

```bash
node scripts/call.mjs \
  --endpoint replica \
  --payload '{"url":"https://item.taobao.com/item.htm?id=...","imageGroup":"detail","maxImages":3}' \
  --productImageFile ./assets/191777469286_.pic.jpg
```

临时指定 API 配置：

```bash
node scripts/call.mjs \
  --endpoint replica \
  --apiBaseUrl "https://your-api-host" \
  --apiKey "your-api-key" \
  --payload '{"url":"https://item.taobao.com/item.htm?id=...","imageGroup":"main"}'
```

## Endpoint

当前开放 endpoint：

| endpoint | method | path | API Key 范围 | 用途 |
| --- | --- | --- | --- | --- |
| `replica` | `POST` | `/api/public/replica/item-detail` | `replica` | 商品详情页解析与复刻 |
| `image` | `POST` | `/api/public/generate/image` | `image` | 提交图片生成 |
| `video` | `POST` | `/api/public/generate/video` | `video` | 提交视频生成 |
| `image-result` | `GET` | `/api/public/generate/image/requests/<requestId>` | `image` | 查询图片生成结果 |
| `video-result` | `GET` | `/api/public/generate/video/requests/<requestId>` | `video` | 查询视频生成结果 |
| `image-models` | `GET` | `/api/public/generate/image/models` | `image` | 查询可用图片模型 |
| `video-models` | `GET` | `/api/public/generate/video/models` | `video` | 查询可用视频模型 |

使用生图、生视频前，请在控制台编辑 API Key，勾选“图片生成”“视频生成”，或把范围设为“全部”。

## 生图与生视频

先查询可用模型，`model` 使用返回的 `id`：

```bash
node scripts/call.mjs --endpoint image-models
node scripts/call.mjs --endpoint video-models
```

生成图片并等待结果：

```bash
node scripts/call.mjs \
  --endpoint image \
  --payload '{"model":"<模型 id>","prompt":"白色背景上的陶瓷咖啡杯","n":1}' \
  --wait
```

使用本地参考图：

```bash
node scripts/call.mjs \
  --endpoint image \
  --payload '{"model":"<模型 id>","prompt":"换成木质桌面背景"}' \
  --imageFile ./assets/191777469286_.pic.jpg \
  --wait
```

用本地首帧图生成视频：

```bash
node scripts/call.mjs \
  --endpoint video \
  --payload '{"model":"<模型 id>","prompt":"镜头缓慢推近","duration":5,"resolution":"720p","aspect_ratio":"16:9"}' \
  --firstFrameFile ./first.png \
  --wait
```

只提交不等待，稍后查询：

```bash
node scripts/call.mjs --endpoint video --payload '{"model":"<模型 id>","prompt":"镜头缓慢推近"}'
# stderr 会输出 requestId=xy_...
node scripts/call.mjs --endpoint video-result --requestId xy_... --wait
```

常用参数：

| 参数 | 适用 | 说明 |
| --- | --- | --- |
| `--wait` | 提交、查询 | 轮询到任务结束 |
| `--requestId` | 提交、查询 | 幂等键。相同内容重复提交返回原任务，不会重复扣费 |
| `--timeoutSeconds` | `--wait` | 等待上限，默认生图 600 秒、生视频 1800 秒。超时后任务仍在运行 |
| `--pollSeconds` | `--wait` | 轮询间隔，默认 5 秒 |
| `--imageFile` | `image`、`video` | 本地参考图，可重复，写入 `urls` |
| `--firstFrameFile` / `--lastFrameFile` | `video` | 本地首帧、尾帧图 |

成功结果：

```json
{
  "code": 200,
  "data": {
    "request_id": "xy_...",
    "kind": "image",
    "status": "succeeded",
    "assets": [{ "type": "image", "url": "https://..." }],
    "quoted_credits": 20
  }
}
```

`status` 可能是 `submitting`、`running`、`succeeded`、`failed`、`unknown`。`unknown` 表示结果未知且可能已产生费用，请先核对账单，不要直接重新提交。

计费规则：

- 按模型价格从 API Key 绑定的团队钱包扣费，失败时释放预占的积分
- 同时按实际价格占用 API Key 配额，配额不足时不会发起生成
- 失败任务的配额在提交失败或查询到失败时退回；结果未知或从未查询到失败的任务不退回，可在控制台重置用量
- 查询结果不扣费，配额用尽时也可以查询

## 请求参数

最小参数：

```json
{
  "url": "淘宝/天猫/小红书/亚马逊商品链接",
  "imageGroup": "detail"
}
```

带用户商品图：

```json
{
  "url": "https://item.taobao.com/item.htm?id=...",
  "imageGroup": "detail",
  "productImageUrls": [
    "https://example.com/my-product.jpg"
  ]
}
```

常用字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `url` | string | 商品详情页链接 |
| `imageGroup` | string | 图片组，支持 `detail` 或 `main` |
| `productImageUrls` | string[] | 用户自己的商品图 URL。传入后会生成复刻图 |
| `productImageFiles` | string[] | 本地商品图路径。脚本会自动上传并转成 URL |
| `modelUrl` | string | 可选模特参考图 URL |
| `model` | string | 图片生成模型 |
| `aspectRatio` | string | 生成比例 |
| `imageSize` | string | 图片尺寸 |
| `maxImages` | number | 最多生成图片数量 |
| `customPrompt` | string | 额外复刻要求 |

## 返回结果

成功时返回结构类似：

```json
{
  "code": 200,
  "data": {
    "itemId": "...",
    "platform": "taobao | xiaohongshu | amazon",
    "imageGroup": "detail",
    "title": "...",
    "price": "...",
    "shopName": "...",
    "location": "...",
    "sourceUrl": "...",
    "productImageUrl": "...",
    "detailImages": ["https://..."],
    "mainImages": ["https://..."],
    "templateImages": ["https://..."],
    "replicaImages": ["https://..."],
    "consumedCredits": 10
  }
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `detailImages` | 商品详情图 |
| `mainImages` | 商品主图 |
| `templateImages` | 可参考的目标商品模板图 |
| `replicaImages` | 使用用户商品图生成的复刻结果 |
| `consumedCredits` | 本次解析消耗的积分 |

只传 `url + imageGroup` 时，接口主要返回目标商品模板素材。传入 `productImageUrls` 或 `productImageFiles` 后，会基于用户商品图生成复刻图，并返回 `replicaImages`。

## 支持平台说明

| 平台 | 链接示例 | 说明 |
| --- | --- | --- |
| 淘宝 | `https://item.taobao.com/item.htm?id=...` | 支持商品详情页解析 |
| 天猫 | `https://detail.tmall.com/item.htm?id=...` | 支持商品详情页解析 |
| 小红书 | 小红书商品或图片相关链接 | 支持商品图素材解析 |
| 亚马逊 | `https://www.amazon.com/dp/<ASIN>` | 支持按 ASIN 解析商品详情 |

亚马逊请使用完整商品页链接，例如 `/dp/<ASIN>` 或 `/gp/product/<ASIN>`。短链请先在浏览器打开，复制跳转后的完整链接再使用。

## 常见错误

| 错误 | 含义 | 处理方式 |
| --- | --- | --- |
| `code=332` | 缺少 Authorization 头 | 检查 `apiKey` 是否配置 |
| `code=333` | API Key 无效、禁用或过期 | 检查并重新创建 Key |
| `code=403` | 权限不足或配额不足 | 检查 Key 权限范围（`replica`、`image`、`video`）或配额 |
| `code=310` | 参数错误 | 查看 `msg`，通常是模型未启用、张数超限或 `requestId` 无效 |
| `code=300` | 业务错误 | 查看 `msg`，通常是链接无法解析、上游失败或余额不足 |

## 安全建议

- 不要把真实 `config.json` 提交到公开仓库
- 不要在对话、截图、日志中暴露完整 API Key
- 生产环境建议使用环境变量注入 API Key
- 为不同应用或环境使用不同 API Key
- 发现泄露后立即禁用旧 Key 并重新创建

## 开发说明

本项目的 API 调用统一走 `scripts/call.mjs`。扩展新能力时，建议继续保持：

- 所有 API 请求集中在 `scripts/call.mjs`
- `SKILL.md` 描述 AI 的触发场景和边界
- `README.md` 面向安装者和使用者
- `config.json.example` 只放占位配置，不放真实密钥
