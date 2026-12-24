// ============================================================================
// Delulu Desktop - LogoLoader Component
// Clean liquid-wave logo fill strictly confined to the logo outline with smooth transition
// ============================================================================

import React, { useEffect, useRef, useState, useId } from 'react';
import { LogoLoaderStatus } from './LogoLoaderStatus';
import './LogoLoader.css';

interface LogoLoaderProps {
    logoUrl?: string | null;
    title: string;
    isReady: boolean;
    className?: string;
}

function formatImageUrl(path?: string | null): string | undefined {
    if (!path) return undefined;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return `https://image.tmdb.org/t/p/original${path}`;
}

const logoCache = new Map<string, { width: number; height: number }>();

export const LogoLoader: React.FC<LogoLoaderProps> = ({
    logoUrl,
    title,
    isReady,
    className = '',
}) => {
    const rawId = useId();
    const maskId = `liquid-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    const formattedLogoUrl = formatImageUrl(logoUrl);

    const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
        Boolean(formattedLogoUrl && logoCache.has(formattedLogoUrl))
    );
    const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(() =>
        formattedLogoUrl ? logoCache.get(formattedLogoUrl) || null : null
    );
    const [imgFailed, setImgFailed] = useState<boolean>(false);
    const [isComplete, setIsComplete] = useState<boolean>(false);

    const wavePathRef = useRef<SVGPathElement>(null);
    const progressRef = useRef<number>(0.25);
    const phaseRef = useRef<number>(0);
    const animFrameRef = useRef<number | null>(null);
    const boundsRef = useRef({ logoBottom: 200, renderedH: 200 });

    // Track exact bounding box of the rendered logo inside the 500x200 canvas
    useEffect(() => {
        if (imgDimensions) {
            const scale = Math.min(500 / imgDimensions.width, 200 / imgDimensions.height);
            const renderedH = imgDimensions.height * scale;
            const renderedY = (200 - renderedH) / 2;
            boundsRef.current = {
                logoBottom: renderedY + renderedH,
                renderedH,
            };
        } else {
            // Centered typography fallback bounds
            boundsRef.current = {
                logoBottom: 130,
                renderedH: 60,
            };
        }
    }, [imgDimensions]);

    // Preload image to detect load success or fallback to text
    useEffect(() => {
        if (!formattedLogoUrl) {
            setImgFailed(true);
            return;
        }

        if (logoCache.has(formattedLogoUrl)) {
            setImgDimensions(logoCache.get(formattedLogoUrl) || null);
            setImgLoaded(true);
            setImgFailed(false);
            return;
        }

        setImgLoaded(false);
        setImgFailed(false);

        const img = new Image();
        img.onload = () => {
            const dims = {
                width: img.naturalWidth || 500,
                height: img.naturalHeight || 200,
            };
            logoCache.set(formattedLogoUrl, dims);
            setImgDimensions(dims);
            setImgLoaded(true);
            setImgFailed(false);
        };
        img.onerror = () => {
            setImgLoaded(false);
            setImgFailed(true);
        };
        img.src = formattedLogoUrl;
    }, [formattedLogoUrl]);

    // Reset state whenever isReady transitions back to false (e.g. mid-playback buffering)
    useEffect(() => {
        if (!isReady) {
            setIsComplete(false);
            progressRef.current = 0.25;
        }
    }, [isReady]);

    // Fluid liquid animation loop strictly confined inside the logo
    useEffect(() => {
        const W = 500;
        const H = 200;

        const updateWave = () => {
            // 1. Advance phase
            phaseRef.current += 0.045;

            // 2. Advance simulated progress
            if (!isReady) {
                // Gently rise towards 85% while connecting to stream
                const target = 0.85;
                progressRef.current += (target - progressRef.current) * 0.022;
            } else {
                // Smoothly surge to 100% when stream is ready
                progressRef.current += (1.0 - progressRef.current) * 0.12;
                if (progressRef.current >= 0.99) {
                    progressRef.current = 1.0;
                    if (!isComplete) {
                        setIsComplete(true);
                    }
                }
            }

            const p = progressRef.current;
            const phase = phaseRef.current;

            // 3. Generate wave path in mask (pure black/white for razor-sharp alpha boundary)
            let waveD = '';
            if (p >= 1) {
                waveD = `M 0 0 L ${W} 0 L ${W} ${H} L 0 ${H} Z`;
            } else if (p <= 0) {
                waveD = `M 0 ${H} L ${W} ${H} L ${W} ${H} L 0 ${H} Z`;
            } else {
                const { logoBottom, renderedH } = boundsRef.current;
                const currentY = logoBottom - p * renderedH;
                const edgeFactor = Math.sin(p * Math.PI);
                const maxAmp = Math.min(8.5, renderedH * 0.12);
                const amp = Math.max(0.5, maxAmp * edgeFactor);
                const wavelength = W * 0.55;

                waveD = `M 0 ${H} L 0 ${currentY.toFixed(1)}`;
                const step = 8;
                for (let x = 0; x <= W; x += step) {
                    const rad = ((x / wavelength) * 2 * Math.PI) + phase;
                    const waveY = currentY + amp * Math.sin(rad) + (amp * 0.3) * Math.sin(rad * 1.8 + phase * 0.5);
                    waveD += ` L ${x} ${waveY.toFixed(1)}`;
                }
                waveD += ` L ${W} ${H} Z`;
            }

            // Directly update path attribute for 60/120 FPS performance
            if (wavePathRef.current) {
                wavePathRef.current.setAttribute('d', waveD);
            }

            animFrameRef.current = requestAnimationFrame(updateWave);
        };

        animFrameRef.current = requestAnimationFrame(updateWave);

        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, [isReady, isComplete]);

    const hasValidImage = Boolean(formattedLogoUrl && imgLoaded && !imgFailed);

    return (
        <div className={`logo-loader-container ${isComplete ? 'is-complete' : ''} ${className}`}>
            <div className="logo-loader-wrap">
                <svg
                    className="logo-loader-svg"
                    viewBox="0 0 500 200"
                    preserveAspectRatio="xMidYMid meet"
                >
                    <defs>
                        <mask id={maskId}>
                            {/* Black base: everything above the wave is transparent */}
                            <rect x="0" y="0" width="500" height="200" fill="black" />
                            {/* White wave: strictly reveals the logo below the wave surface */}
                            <path ref={wavePathRef} fill="white" />
                        </mask>
                    </defs>

                    {/* ── Layer 1: Base Logo (50% Transparent Silhouette) ── */}
                    {hasValidImage ? (
                        <image
                            href={formattedLogoUrl}
                            x="0"
                            y="0"
                            width="500"
                            height="200"
                            preserveAspectRatio="xMidYMid meet"
                            className="logo-layer-base"
                        />
                    ) : (
                        <text
                            x="250"
                            y="100"
                            textAnchor="middle"
                            dominantBaseline="central"
                            className="logo-text-base"
                        >
                            {title}
                        </text>
                    )}

                    {/* ── Layer 2: Filled Liquid Wave Logo (100% Opacity, strictly masked) ── */}
                    <g mask={`url(#${maskId})`}>
                        {hasValidImage ? (
                            <image
                                href={formattedLogoUrl}
                                x="0"
                                y="0"
                                width="500"
                                height="200"
                                preserveAspectRatio="xMidYMid meet"
                                className="logo-layer-filled"
                            />
                        ) : (
                            <text
                                x="250"
                                y="100"
                                textAnchor="middle"
                                dominantBaseline="central"
                                className="logo-text-filled"
                            >
                                {title}
                            </text>
                        )}
                    </g>
                </svg>
            </div>
            <LogoLoaderStatus isReady={isReady} />
        </div>
    );
};
