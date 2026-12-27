// OS 7.0 社交卡片首屏探针 (<=2KiB) | changkaishe-hue/sillytavern-social-renderer v3.1.2
export const SOCIAL_RENDERER_ATTRIBUTION = Object.freeze({
  source: 'changkaishe-hue/sillytavern-social-renderer',
  url: 'https://github.com/changkaishe-hue/sillytavern-social-renderer',
  baseVersion: '3.1.2',
});
const P = 'QQ(?:聊天|群|私聊)?|微信(?:聊天|群|私聊)?|WeChat|LINE(?:聊天|群)?|连我|短信|手机短信|iMessage|SMS|邮件|邮箱|Email|百度贴吧|贴吧|tieba|论坛|NGA|校园墙|表白墙|匿名版|BBS|知乎|zhihu|豆瓣(?:小组|电影|读书|图书|评分)?|douban|朋友圈|微信朋友圈|moments|微博|新浪微博|weibo|热搜(?:榜)?|微博热搜|X|推特|Twitter|小红书|RED|xiaohongshu|抖音|短视频|TikTok|douyin|B站|哔哩哔哩|bilibili|YouTube|YT|油管|直播(?:间)?|弹幕直播|Pornhub|PH|P站视频|网易云(?:音乐)?|音乐|歌曲|Pixiv|P站(?:插画)?|Fanbox|Pixiv\\s*Fanbox|Fantia|ファンティア|OnlyFans|OF|淘宝|天猫|taobao|闲鱼|二手|商品卡|外卖|订单|支付|账单|新闻|快讯|公告|警情通报|通告';
const BR = new RegExp(`(?:^|\\n)\\s*[\\[【]\\s*(?:${P})(?:\\s*[｜|：:\\-—]|\\s*[\\]】])`, 'i');
const XR = new RegExp(`<(?:${P})\\s*>[\\s\\S]*?<\\/(?:${P})\\s*>`, 'i');
export const hasSocialCardTag = (t) => typeof t === 'string' && t.length > 0 && (XR.test(t) || BR.test(t));
export function shouldAutoRenderSocialCards({ era = '', cardId = '', declared = null, userOverride = null } = {}) {
  if (typeof userOverride === 'boolean') return userOverride;
  if (typeof declared === 'boolean') return declared;
  return String(era || '').trim().toLowerCase() === 'modern' || /^jinhe\.modern\./i.test(String(cardId || '').trim());
}
export async function loadSocialCardKernel() {
  const [parser, renderer] = await Promise.all([import('./social_card_parser.js'), import('../ui/social_card_renderer.js')]);
  return { parser, renderer };
}
