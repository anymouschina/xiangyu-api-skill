---
name: xiangyu-api
description: 像域平台对外 API 唯一 skill。当 AI 需要调用本平台的能力（一期：一键复刻淘宝/天猫/小红书/亚马逊商品详情页，提取标题/价格/详情图/主图），都必须使用这个 skill。触发词：复刻详情页、抓淘宝商品、解析小红书商品图、淘宝详情页提取、xiaohongshu 商品图、amazon 商品图、亚马逊详情页、像域平台 API。本 skill 通过同目录 config.json 配置 apiBaseUrl + apiKey（sk-xxx）并通过 scripts/call.mjs 统一发起请求。
---
# 像域平台 API（Xiangyu API）

像域平台对外 API 的唯一 skill，使用 apiKey（`sk-xxx`）鉴权。

## 唯一路径

涉及以下任一场景时只能使用本 skill：

- 一键复刻商品详情页（淘宝、天猫、小红书、亚马逊）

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

## Endpoint 列表（一期）

| endpoint    | method | path                                | 必填 payload            |
| ----------- | ------ | ----------------------------------- | ----------------------- |
| `replica` | POST   | `/api/public/replica/item-detail` | `{ url, imageGroup }`，可选 `productImageUrls` |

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

接到非 200 一律按字面意思 surface，**不重试、不降级、不切换 endpoint**。常见错误：

- `code=332`：缺 Authorization 头
- `code=333`：SK 无效 / 已禁用 / 已过期
- `code=403`：SK 范围不含 replica，或 SK 配额已用尽
- `code=300`：业务错误（链接无法解析、上游失败、主账号余额不足等），`msg` 字段写明原因

## 失败排查

| 现象         | 检查                                                                                 |
| ------------ | ------------------------------------------------------------------------------------ |
| 332          | `config.json` 是否填了 `apiKey`，是否真的发出了 `Authorization: Bearer sk-xxx` |
| 333          | portal 上看 key 是否启用、未过期                                                     |
| 403 + 范围   | portal 编辑 key，把 `replica` 加入范围或改成"全部"                                 |
| 403 + 配额   | portal 编辑 key 提额度，或"重置用量"                                                 |
| 300 余额不足 | 主账号充值积分                                                                       |
