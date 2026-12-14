// src/components/login/loginMethodIcons.ts
// 登录方式的图标。平台只声明图标的名字（LoginMethod.iconKey），这里按名字到 src/assets/providers/
// 里取同名的 .svg；没有这个文件就没有图标。加一种登录方式的图标只要往那个文件夹放一个文件（原来的几个随平台迁进了
// 音源模组的 core，现在这里没有文件）。
// Folium 2.0 的音源模组给的是图片的地址（模组目录里的图片，folia-mod://；或 https、data: 地址），原样用。
//
// 例外是 QQ 扫码与微信扫码这两种方式：模组自带的那两张图缩到 16px 看不清，这里按方式名换成随包的两张
// （QQ 的企鹅、微信的绿方块），不再取模组的图。

import qqMethodArt from '../../assets/providers/method-qq.png';
import wechatMethodArt from '../../assets/providers/method-wechat.png';

const ICONS = import.meta.glob<string>('../../assets/providers/*.svg', { eager: true, query: '?url', import: 'default' });

const PICTURE_URL = /^(?:folia-mod:\/\/|https:\/\/|data:image\/)/;

// 顺序有讲究：微信的地址里也带 qq（weixin.qq.com），先认微信。
const BUNDLED_METHOD_ART: Array<{ test: RegExp; src: string }> = [
    { test: /wechat|weixin|微信/i, src: wechatMethodArt },
    { test: /\bqq\b|qq音乐|企鹅/i, src: qqMethodArt },
];

export const loginMethodIcon = (iconKey: string, methodId = ''): string => {
    const hay = `${methodId} ${iconKey}`;
    const bundled = BUNDLED_METHOD_ART.find(art => art.test.test(hay));
    if (bundled) return bundled.src;
    return PICTURE_URL.test(iconKey) ? iconKey : ICONS[`../../assets/providers/${iconKey}.svg`] ?? '';
};