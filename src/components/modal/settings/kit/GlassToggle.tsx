import React from 'react';
import { motion } from 'framer-motion';
import { useRowAria } from './Row';

// src/components/modal/settings/kit/GlassToggle.tsx
// 第 26 期《一颗开关的 10 种性格》· 04 液态玻璃开关，网页版移植。
// 原片坐标 580×264 的轨道、248×216 的球，等比缩到和原来开关一样宽的行内尺寸 40×18.2（K = 18.2/264），
// 开关的配色、渐变、外辉光、白壁、色散细边和高光月牙都照原版数值搬过来；
// 原片衬的是深蓝底，放到暖白面板上会在透明渐变下泛橙，所以照原版那层「玻璃本身」的冷色又压了一层冷色底；
// 只走原版 mini 分支那套渐变/高光/色散（不叠 backdrop-filter：安卓 WebView 里十几块背景模糊容易把合成层拖黑），
// 所以页面本身透过来，玻璃感靠轨道四段渐变和球的高光壁来给。

const K = 18.2 / 264;
const TRACK_W = 580 * K; // 43.9
const TRACK_H = 264 * K; // 20
const KNOB_W = 248 * K; // 18.8
const KNOB_H = 216 * K; // 16.4
const MARGIN = 24 * K; // 1.8
const TRAVEL = TRACK_W - MARGIN * 2 - KNOB_W; // 21.5

type GlassToggleProps = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    labelledBy?: string;
};

export const GlassToggle: React.FC<GlassToggleProps> = ({ checked, onChange, disabled, labelledBy }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        {...useRowAria()}
        {...(labelledBy ? { 'aria-labelledby': labelledBy } : {})}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="group relative shrink-0 rounded-full disabled:cursor-not-allowed disabled:opacity-40"
        style={{
            width: TRACK_W,
            height: TRACK_H,
            // 轨道：青 → 近白 → 品红，开得越大越实（原版 .20+.25 / .14+.14 / .20+.22）
            background: checked
                ? 'linear-gradient(118deg, rgba(90,215,255,0.55) 0%, rgba(226,248,255,0.34) 50%, rgba(255,105,205,0.48) 100%), linear-gradient(180deg, rgba(12,44,82,0.30), rgba(6,20,40,0.42))'
                : 'linear-gradient(118deg, rgba(90,215,255,0.34) 0%, rgba(226,248,255,0.26) 50%, rgba(255,105,205,0.28) 100%), linear-gradient(180deg, rgba(12,44,82,0.18), rgba(6,20,40,0.26))',
            boxShadow: checked
                ? '0 0 10px rgba(110,240,255,0.55), 0 1px 2px rgba(8,30,60,0.22), inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 2px rgba(4,20,40,0.35)'
                : '0 1px 2px rgba(8,30,60,0.14), inset 0 1px 0 rgba(255,255,255,0.75), inset 0 -1px 2px rgba(4,20,40,0.22)',
            border: '1px solid rgba(255,255,255,0.70)',
            transition: 'background 320ms cubic-bezier(.19,1,.26,1), box-shadow 320ms cubic-bezier(.19,1,.26,1)',
        }}
    >
        {/* 球：白高光 → 冰蓝 → 淡紫 → 白壁（原版径向四段） */}
        <motion.span
            className="absolute"
            style={{
                top: (TRACK_H - KNOB_H) / 2,
                left: MARGIN,
                width: KNOB_W,
                height: KNOB_H,
                borderRadius: KNOB_H / 2,
                background:
                    'radial-gradient(115% 115% at 34% 24%, #ffffff 0%, rgba(240,253,255,0.98) 26%, rgba(150,232,255,0.86) 62%, rgba(196,148,255,0.78) 88%, rgba(255,255,255,0.95) 100%)',
                boxShadow:
                    '0 1px 3px rgba(6,32,62,0.30), 0 0 8px rgba(110,240,255,0.45), inset 0 0 0 1px rgba(255,255,255,0.92), inset -1.5px 0 2px rgba(255,96,168,0.55), inset 1.5px 0 2px rgba(96,230,255,0.55), inset 0 -1px 2px rgba(60,120,170,0.22)',
            }}
            animate={{ x: checked ? TRAVEL : 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22, mass: 1 }}
            whileTap={{ scaleX: 1.16 }}
        >
            {/* 左上高光月牙：原版旋转 -18° 的一笔 */}
            <span
                aria-hidden="true"
                className="absolute rounded-full"
                style={{
                    left: '16%',
                    top: '12%',
                    width: '62%',
                    height: '52%',
                    borderTop: '1.6px solid rgba(255,255,255,0.92)',
                    borderLeft: '1.2px solid rgba(255,255,255,0.45)',
                    borderRightColor: 'transparent',
                    borderBottomColor: 'transparent',
                    transform: 'rotate(-18deg)',
                }}
            />
            {/* 底部回弹的亮边 */}
            <span
                aria-hidden="true"
                className="absolute inset-x-[18%] bottom-[8%] h-[2px] rounded-full"
                style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0) 100%)' }}
            />
        </motion.span>
    </button>
);

export default GlassToggle;
