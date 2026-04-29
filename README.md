# Xiangyu API Skill

电商 API Skill 包。安装到支持 Skill/Agent 扩展的 AI 应用后，AI 可以通过统一脚本调用开放 API，完成商品详情页解析、商品素材提取与详情页复刻。

## 能力范围

- 解析淘宝、天猫、小红书、亚马逊商品链接
- 提取商品标题、价格、店铺、来源链接等基础信息
- 提取详情图、主图与模板图
- 上传本地商品图并作为用户自有商品素材
- 基于目标商品模板图生成复刻图
- 返回 `replicaImages`、`templateImages`、`detailImages`、`mainImages` 等结构化结果
- 统一管理 API Base URL、API Key、鉴权与错误语义

适合用于：

- 电商详情页快速复刻
- 商品图素材采集
- 商品主图/详情图生成工作流
- AI Agent 电商自动化链路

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
  "apiBaseUrl": "https://your-api-host",
  "apiKey": "your-api-key"
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `apiBaseUrl` | API 地址，不要以 `/` 结尾 |
| `apiKey` | 控制台或服务方提供的 API Key |

也可以通过环境变量配置：

```bash
export XIANGYU_API_BASE_URL="https://your-api-host"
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

| endpoint | method | path | 用途 |
| --- | --- | --- | --- |
| `replica` | `POST` | `/api/public/replica/item-detail` | 商品详情页解析与复刻 |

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
| `code=403` | 权限不足或配额不足 | 检查 Key 权限范围或配额 |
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
