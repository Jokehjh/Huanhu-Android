import React, { useState } from 'react';
import RingLoader from './RingLoader';
import PetalsLoader from './PetalsLoader';
import WaterLoader from './WaterLoader';
import SpectrumWall from './SpectrumWall';
import JellySwitch from './JellySwitch';

// src/components/motion/MotionGallery.tsx
// 从 xiaxia-motion-library 移植的纯 Canvas 2D 动效预览画廊。
// 第一版仅作预览：卡片内循环播放，挑中后再正式接入对应界面。

interface MotionGalleryProps {
    isDaylight: boolean;
}

interface MotionItem {
    key: string;
    name: string;
    source: string;
    /** 卡片背景：深色动效用深底，浅色花瓣用浅底。 */
    tone: 'dark' | 'light';
    render: () => React.ReactNode;
}

const JellySwitchPreview: React.FC = () => {
    const [on, setOn] = useState(false);
    return <JellySwitch checked={on} onChange={() => setOn(v => !v)} width={150} height={74} ariaLabel="果冻弹跳开关预览" />;
};

const ITEMS: MotionItem[] = [
    { key: 'ring', name: '流光圆环', source: '第 30 期 · 加载', tone: 'dark', render: () => <RingLoader size={150} /> },
    { key: 'petals', name: '花瓣绽放', source: '第 30 期 · 加载', tone: 'light', render: () => <PetalsLoader size={150} /> },
    { key: 'water', name: '水滴注满', source: '第 30 期 · 加载', tone: 'dark', render: () => <WaterLoader size={150} /> },
    { key: 'spectrum', name: '频谱声柱墙', source: '第 28 期 · 音量', tone: 'dark', render: () => <SpectrumWall size={150} /> },
    { key: 'jelly', name: '果冻弹跳开关', source: '第 26 期 · 开关', tone: 'light', render: () => <JellySwitchPreview /> },
];

const MotionGallery: React.FC<MotionGalleryProps> = ({ isDaylight }) => (
    <div className="grid gap-3 sm:grid-cols-2">
        {ITEMS.map(item => (
            <section
                key={item.key}
                className={`overflow-hidden rounded-xl border ${isDaylight ? 'border-black/10' : 'border-white/10'}`}
            >
                <div
                    className={`flex h-44 items-center justify-center ${
                        item.tone === 'dark'
                            ? 'bg-[#0b0b17]'
                            : 'bg-gradient-to-br from-[#fff9f5] to-[#f3dfec]'
                    }`}
                >
                    {item.render()}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="text-[12px] font-semibold">{item.name}</span>
                    <span className="text-[10px] opacity-60">{item.source}</span>
                </div>
            </section>
        ))}
    </div>
);

export default MotionGallery;
