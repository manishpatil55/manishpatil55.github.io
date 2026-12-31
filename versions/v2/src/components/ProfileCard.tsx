'use client';

import React, { useEffect, useRef } from 'react';
import './ProfileCard.css';

/**
 * Based on ProfileCard from reactbits.dev. The card follows the pointer on springs and
 * only `transform` and `opacity` ever change, so nothing is repainted while it moves.
 */
interface ProfileCardProps {
    avatarUrl: string;
    /** The photo while nobody points at the card. It fades into `avatarUrl`. */
    restAvatarUrl?: string;
    miniAvatarUrl?: string;
    behindGlowColor?: string;
    className?: string;
    enableTilt?: boolean;
    enableMobileTilt?: boolean;
    mobileTiltSensitivity?: number;
    name?: string;
    title?: string;
    handle?: string;
    status?: string;
    contactText?: string;
    showUserInfo?: boolean;
    onContactClick?: () => void;
}

const clamp = (v: number) => Math.min(1, Math.max(-1, v));

const ProfileCard = ({
    avatarUrl,
    restAvatarUrl,
    miniAvatarUrl,
    behindGlowColor = '#64ffda',
    className = '',
    enableTilt = true,
    enableMobileTilt = false,
    mobileTiltSensitivity = 5,
    name = '',
    title = '',
    handle = '',
    status = '',
    contactText = 'Contact',
    showUserInfo = true,
    onContactClick
}: ProfileCardProps) => {
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;

        const still = !enableTilt || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // -1 to 1 from one edge of the card to the other
        const x = { now: 0, speed: 0, target: 0 };
        const y = { now: 0, speed: 0, target: 0 };
        const light = { now: 0, target: 0 };
        let raf = 0, last = 0, slowUntil = 0;
        let touch: number | null = null;

        const write = () => {
            root.style.setProperty('--pc-x', still ? '0' : x.now.toFixed(4));
            root.style.setProperty('--pc-y', still ? '0' : y.now.toFixed(4));
            root.style.setProperty('--pc-on', light.now.toFixed(3));
        };

        const frame = (now: number) => {
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
            last = now;
            const slow = now < slowUntil;
            const pull = slow ? 24 : 130, drag = slow ? 9 : 20;
            const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
            for (let i = 0; i < steps; i++) {
                for (const axis of [x, y]) {
                    axis.speed += (pull * (axis.target - axis.now) - drag * axis.speed) * h;
                    axis.now += axis.speed * h;
                }
            }
            light.now += (light.target - light.now) * (1 - Math.exp(-dt / (light.target > light.now ? 0.16 : slow ? 0.8 : 0.35)));

            const moving = [x, y].some((a) => Math.abs(a.target - a.now) > 0.001 || Math.abs(a.speed) > 0.001) || Math.abs(light.target - light.now) > 0.003;
            if (moving) {
                raf = requestAnimationFrame(frame);
            } else {
                x.now = x.target;
                y.now = y.target;
                light.now = light.target;
                raf = 0; // nothing runs until the pointer moves again
            }
            write();
        };

        const aim = (nx: number, ny: number, on: boolean) => {
            x.target = clamp(nx);
            y.target = clamp(ny);
            light.target = on ? 1 : 0;
            slowUntil = 0;
            if (raf) return;
            last = performance.now();
            raf = requestAnimationFrame(frame);
        };
        const release = () => aim(0, 0, false);

        // measured on the outer box, which never tilts, so the edges cannot flicker
        const follow = (e: PointerEvent) => {
            const box = root.getBoundingClientRect();
            aim(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1, true);
        };
        const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse' || e.pointerId === touch) follow(e); };
        const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') release(); };
        const onDown = (e: PointerEvent) => { if (e.pointerType !== 'mouse') { touch = e.pointerId; follow(e); } };
        const onUp = (e: PointerEvent) => { if (e.pointerId === touch) { touch = null; release(); } };

        const onOrientation = (e: DeviceOrientationEvent) => {
            if (e.beta == null || e.gamma == null) return;
            aim((e.gamma * mobileTiltSensitivity) / 150, ((e.beta - 20) * mobileTiltSensitivity) / 150, true);
        };
        const onClick = (e: MouseEvent) => {
            if (!enableMobileTilt || still || (e.target as Element).closest('button') || !window.matchMedia('(hover: none)').matches) return;
            const Motion = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
            if (!Motion) return;
            const listen = () => window.addEventListener('deviceorientation', onOrientation);
            if (Motion.requestPermission) Motion.requestPermission().then((s) => { if (s === 'granted') listen(); }).catch(() => {});
            else listen();
        };

        root.addEventListener('pointerenter', onMove);
        root.addEventListener('pointermove', onMove);
        root.addEventListener('pointerleave', onLeave);
        root.addEventListener('pointerdown', onDown);
        root.addEventListener('pointerup', onUp);
        root.addEventListener('pointercancel', onUp);
        root.addEventListener('click', onClick);

        // the first time it is seen, it turns once towards you and settles
        const seen = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            seen.disconnect();
            if (still || raf) return;
            x.now = 0.6;
            y.now = -0.5;
            light.now = 1;
            write();
            release();
            slowUntil = performance.now() + 1600;
        }, { threshold: 0.5 });
        seen.observe(root);

        return () => {
            cancelAnimationFrame(raf);
            seen.disconnect();
            root.removeEventListener('pointerenter', onMove);
            root.removeEventListener('pointermove', onMove);
            root.removeEventListener('pointerleave', onLeave);
            root.removeEventListener('pointerdown', onDown);
            root.removeEventListener('pointerup', onUp);
            root.removeEventListener('pointercancel', onUp);
            root.removeEventListener('click', onClick);
            window.removeEventListener('deviceorientation', onOrientation);
        };
    }, [enableTilt, enableMobileTilt, mobileTiltSensitivity]);

    return (
        <div ref={rootRef} className={`pc-card-wrapper ${className}`.trim()} style={{ '--pc-glow': behindGlowColor } as React.CSSProperties}>
            <span className="pc-behind" aria-hidden="true" />
            <div className="pc-card">
                <span className="pc-foil" aria-hidden="true" />
                <div className="pc-photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={restAvatarUrl || avatarUrl} alt={name} draggable={false} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {restAvatarUrl && <img className="pc-photo-lit" src={avatarUrl} alt="" draggable={false} />}
                </div>
                <span className="pc-glare" aria-hidden="true" />
                <div className="pc-details">
                    <h3>{name}</h3>
                    <p>{title}</p>
                </div>
                {showUserInfo && (
                    <div className="pc-user-info">
                        <div className="pc-user-details">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className="pc-mini-avatar" src={miniAvatarUrl || avatarUrl} alt="" draggable={false} />
                            <div className="pc-user-text">
                                <div className="pc-handle">@{handle}</div>
                                {status && <div className="pc-status">{status}</div>}
                            </div>
                        </div>
                        <button className="pc-contact-btn" onClick={onContactClick} type="button">{contactText}</button>
                    </div>
                )}
                <span className="pc-rim" aria-hidden="true" />
            </div>
        </div>
    );
};

export default React.memo(ProfileCard);
