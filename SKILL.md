---
name: xiangyu-api
description: 像域平台对外 API 唯一 skill。当 AI 需要调用本平台的能力（一键复刻淘宝/天猫/小红书/亚马逊商品详情页，提取标题/价格/详情图/主图；文生图、参考图生图；文生视频、图生视频），都必须使用这个 skill。触发词：复刻详情页、抓淘宝商品、解析小红书商品图、淘宝详情页提取、xiaohongshu 商品图、amazon 商品图、亚马逊详情页、生图、生成图片、文生图、图生图、生视频、生成视频、文生视频、图生视频、像域平台 API。本 skill 通过同目录 config.json 配置 apiBaseUrl + apiKey（sk-xxx）并通过 scripts/call.mjs 统一发起请求。
---
# 像域平台 API（Xiangyu API）

像域平台对外 API 的唯一 skill，使用 apiKey（`sk-xxx`）鉴权。

## 唯一路径

涉及以下任一场景时只能使用本 skill：

- 一键复刻商品详情页（淘宝、天猫、小红书、亚马逊）
- 生成图片（文生图、参考图生图）
- 生成视频（文生视频、首尾帧或参考图生视频）

禁止：

- 直接 fetch 后端 URL 而绕过本脚本
- 在多个 skill 中各自维护一套 apiKey / apiBaseUrl
- 使用过期的或自己造的 endpoint

## 配置

读取同目录 `config.json`（或环境变量 `XIANGYU_API_BASE_URL` / `XIANGYU_API_KEY`）：

```json
{
  "apiBaseUrl": "https://your-host",
  "apiKey": "sk-xxxxxxxx"
}
```

字段：

- `apiBaseUrl`：像域前台 API 域名，无尾部斜杠
- `apiKey`：portal "API Keys" 页面创建的 sk-xxx

优先级：CLI 参数 > config.json > 环境变量。缺任一必需字段直接失败。

## 执行方式

统一脚本：

```bash
node agents-cli/skills/xiangyu-api/scripts/call.mjs \
  --endpoint replica \
  --payload '{"url":"https://item.taobao.com/item.htm?id=...","imageGroup":"detail"}'
```

可选：

- `--payloadFile /abs/path.json`
- `--productImageFile /abs/path.png`：可重复传；脚本会先调用像域 `/api/upload/image` 上传到 OSS，再把返回 URL 自动追加到 `productImageUrls`
- `--apiBaseUrl <url>` `--apiKey <sk>` `--config <path>`

## Endpoint 列表

| endpoint       | method | path                                          | 范围      | 必填                                           |
| -------------- | ------ | --------------------------------------------- | --------- | ---------------------------------------------- |
| `replica`      | POST   | `/api/public/replica/item-detail`             | `replica` | `{ url, imageGroup }`，可选 `productImageUrls` |
| `image`        | POST   | `/api/public/generate/image`                  | `image`   | `{ model, prompt }`                            |
| `video`        | POST   | `/api/public/generate/video`                  | `video`   | `{ model, prompt }`                            |
| `image-result` | GET    | `/api/public/generate/image/requests/<id>`    | `image`   | `--requestId`                                  |
| `video-result` | GET    | `/api/public/generate/video/requests/<id>`    | `video`   | `--requestId`                                  |
| `image-models` | GET    | `/api/public/generate/image/models`           | `image`   | 无                                             |
| `video-models` | GET    | `/api/public/generate/video/models`           | `video`   | 无                                             |

## 生图与生视频

先用 `image-models` / `video-models` 查可用模型，`model` 必须取返回的 `id`，不要猜。可选参数和价格也以返回的 `pricing`、`options`、`capabilities` 为准。

```bash
# 查模型
node agents-cli/skills/xiangyu-api/scripts/call.mjs --endpoint image-models

# 文生图并等待结果
node agents-cli/skills/xiangyu-api/scripts/call.mjs \
  --endpoint image \
  --payload '{"model":"<模型 id>","prompt":"白色背景上的陶瓷咖啡杯","size":"1:1","n":1}' \
  --wait

# 本地参考图生图：自动上传并写入 urls
node agents-cli/skills/xiangyu-api/scripts/call.mjs \
  --endpoint image \
  --payload '{"model":"<模型 id>","prompt":"换成木质桌面背景"}' \
  --imageFile ./product.png \
  --wait

# 首帧图生视频：自动上传并写入 firstFrameUrl
node agents-cli/skills/xiangyu-api/scripts/call.mjs \
  --endpoint video \
  --payload '{"model":"<模型 id>","prompt":"镜头缓慢推近","duration":5,"resolution":"720p","aspect_ratio":"16:9"}' \
  --firstFrameFile ./first.png \
  --wait
```

CLI 参数：

- `--wait`：轮询到任务结束。不加时只提交，立即返回 `running`
- `--requestId <id>`：幂等键，匹配 `[A-Za-z0-9_-]{16,100}`。不传时脚本自动生成，并在提交前输出到 stderr（`requestId=...`）
- `--timeoutSeconds <n>`：等待上限，默认生图 600、生视频 1800。超时只是停止等待，任务仍在运行
- `--pollSeconds <n>`：轮询间隔，默认 5
- `--imageFile <path>`：可重复，本地参考图，写入 `urls`
- `--firstFrameFile <path>` / `--lastFrameFile <path>`：仅视频，本地首帧/尾帧图

### `image` 入参

- `model`、`prompt`：必填
- `urls`：参考图 URL 列表
- `size`：比例或像素尺寸，取值以模型参数为准
- `quality`、`image_size`、`resolution`：清晰度档位，取值以模型参数为准
- `n`：张数，1 到 4
- `seed`：随机种子

### `video` 入参

- `model`、`prompt`：必填
- `duration`：时长（秒）
- `resolution`：如 `720p`、`1080p`
- `aspect_ratio`：如 `16:9`
- `firstFrameUrl`、`lastFrameUrl`：首帧、尾帧图 URL
- `urls`：参考图 URL 列表
- `videoUrls`、`audioUrls`：参考视频、音频 URL 列表

其他模型参数会原样透传。`user_id`、`org_id`、`credits` 等身份和计费字段会被忽略，扣费团队固定为 Key 绑定的团队。

### 生成结果

```json
{
  "code": 200,
  "data": {
    "request_id": "xy_...",
    "kind": "image",
    "model": "...",
    "status": "succeeded",
    "assets": [{ "type": "image", "url": "https://..." }],
    "quoted_credits": 20
  }
}
```

`status` 的含义：

| status                  | 含义                       | 处理                                   |
| ----------------------- | -------------------------- | -------------------------------------- |
| `submitting`、`running` | 进行中                     | 继续查询，不要重新提交                 |
| `succeeded`             | 成功，文件在 `assets`      | 把 URL 交给用户                        |
| `failed`                | 失败，原因在 `error`       | 原样告知用户，由用户决定是否重新生成   |
| `unknown`               | 结果未知，可能已产生费用   | 告知用户先核对账单，不要自动重新提交   |

生成请求不是幂等操作，每次新的 `requestId` 都可能产生费用：

- `--wait` 超时（退出码 3）或连接中断时，用同一个 `requestId` 查询，不要重新提交：`--endpoint image-result --requestId <id> --wait`
- 查询结果不扣费，配额用尽时也可以查询

### 生成计费

- 按模型价格从 Key 绑定的团队钱包扣费：提交时预占，成功时实扣，失败时释放
- 同时按实际价格占用 Key 配额，并返回在 `quoted_credits`。配额不足时不会发起生成
- 失败任务的配额在提交失败或查询到失败时退回；结果为 `unknown` 或从未查询到失败的任务不退回

### `replica` 入参

```json
{
  "url": "淘宝/天猫/小红书/亚马逊 商品链接",
  "imageGroup": "detail",
  "productImageUrls": ["https://.../your-product.jpg"]
}
```

`imageGroup` 可选 `"detail"` 或 `"main"`。

只传 `url + imageGroup` 时，接口返回目标商品的模板素材。传入 `productImageUrls` 后，接口会把这些图片作为用户自己的商品图，基于目标商品模板图生成真正的复刻图，并返回 `replicaImages`。

可选生成参数：

- `productImageUrls`：用户商品图 URL 列表，至少 1 张；不传则只取模板素材
- `productImageFiles`：本地商品图路径列表，脚本会自动上传并转成 `productImageUrls`
- 本地图片也可通过 CLI `--productImageFile ./my-product.png` 传入，不需要手工准备 URL
- `modelUrl`：可选模特参考图 URL
- `model`：图片生成模型，默认 `gpt-image-2-all`
- `aspectRatio`：默认 `3:4`
- `imageSize`：默认 `1K`
- `maxImages`：最多生成多少张；不传时按当前 `imageGroup` 解析出的模板图全量生成，最大 80
- `customPrompt`：额外复刻要求

亚马逊请粘贴完整商品页（`https://www.amazon.<tld>/dp/<ASIN>` 或 `/gp/product/<ASIN>`），后端调用 justoneapi SDK `client.amazon.get_product_detail_v1(asin, country)` 拉取详情；country 按域名自动选择（`amazon.com→US`、`amazon.co.uk→GB`、`amazon.co.jp→JP` 等）。`amzn.to` 短链不能直接识别 ASIN，请先在浏览器打开后再粘贴解析后的链接。

### `replica` 返回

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
    "detailImages": ["..."],
    "mainImages": ["..."],
    "templateImages": ["..."],
    "replicaImages": ["..."],
    "consumedCredits": 10
  }
}
```

每次成功取模板素材扣 10 积分（与登录态调用同价），同时在 SK 上累加 used_credits。若传入 `productImageUrls` 触发生成，图片生成模型会按模型自身价格额外从绑定团队钱包扣费。

## 失败语义

接到非 200 一律按字面意思 surface，**不重试、不降级、不切换 endpoint、不换模型**。`--wait` 对查询请求的网络错误和 5xx 会继续轮询，这不是重新提交。脚本退出码：`0` 成功或已受理，`1` 失败或结果未知，`2` 参数错误，`3` 等待超时。常见错误：

- `code=332`：缺 Authorization 头
- `code=333`：SK 无效 / 已禁用 / 已过期
- `code=403`：SK 范围不含当前能力（`replica` / `image` / `video`），或 SK 配额已用尽
- `code=310`：参数错误（模型未启用、张数超限、`requestId` 无效或已被不同内容使用等）
- `code=300`：业务错误（链接无法解析、上游失败、主账号余额不足等），`msg` 字段写明原因

## 失败排查

| 现象         | 检查                                                                                 |
| ------------ | ------------------------------------------------------------------------------------ |
| 332          | `config.json` 是否填了 `apiKey`，是否真的发出了 `Authorization: Bearer sk-xxx` |
| 333          | portal 上看 key 是否启用、未过期                                                     |
| 403 + 范围   | portal 编辑 key，把提示的范围（`replica` / `image` / `video`）加入或改成"全部"     |
| 403 + 配额   | portal 编辑 key 提额度，或"重置用量"                                                 |
| 300 余额不足 | 主账号充值积分                                                                       |
