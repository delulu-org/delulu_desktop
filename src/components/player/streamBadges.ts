// ============================================================================
// Delulu Desktop - Stream Metadata Badges Extractor
// Pure hardware badge resolver powered strictly by decoded libmpv bitstream
// Compatible with both camelCase (Tauri serde rename) and snake_case formats
// ============================================================================

import type { StreamMetadataPayload } from '@delulu/shell';

export function extractStreamBadges(meta?: StreamMetadataPayload | null): string[] {
    if (!meta) return [];

    const badges: string[] = [];

    // 1. Resolution (Actual decoded pixel dimensions from libmpv)
    const w = Number((meta as any).videoW ?? meta.video_w) || 0;
    const h = Number((meta as any).videoH ?? meta.video_h) || 0;
    if (w >= 3800 || h >= 2000) {
        badges.push('4K UHD');
    } else if (w >= 2500 || h >= 1400) {
        badges.push('1440P');
    } else if (w >= 1900 || h >= 1000) {
        badges.push('1080P');
    } else if (w >= 1200 || h >= 700) {
        badges.push('720P');
    } else if (h > 0) {
        badges.push(`${h}P`);
    }

    // 2. Dynamic Range / HDR / Dolby Vision (Bitstream color metadata from libmpv)
    const gamma = String((meta as any).colorGamma || meta.color_gamma || '').toLowerCase();
    const matrix = String((meta as any).colorMatrix || meta.color_matrix || '').toLowerCase();
    const vCodec = String((meta as any).videoCodec || meta.video_codec || '').toLowerCase();
    const pixFmt = String((meta as any).pixelFormat || meta.pixel_format || '').toLowerCase();

    if (matrix.includes('dolbyvision') || vCodec.includes('dvhe') || vCodec.includes('dvh1')) {
        badges.push('DOLBY VISION');
    } else if (gamma === 'pq') {
        badges.push('HDR10');
    } else if (gamma === 'hlg') {
        badges.push('HLG');
    }

    if (pixFmt.includes('10')) {
        badges.push('10-BIT');
    }

    // 3. Video Codec (Demuxed stream format from libmpv)
    if (vCodec.includes('hevc') || vCodec.includes('h265')) {
        badges.push('HEVC');
    } else if (vCodec.includes('h264') || vCodec.includes('avc')) {
        badges.push('AVC');
    } else if (vCodec.includes('av1')) {
        badges.push('AV1');
    } else if (vCodec.includes('vp9')) {
        badges.push('VP9');
    } else if (vCodec.includes('prores')) {
        badges.push('PRORES');
    }

    // 4. Audio Codec & Channels (Demuxed audio parameters from libmpv)
    const channels = String((meta as any).audioChannels || meta.audio_channels || '').toLowerCase();
    const aCodec = String((meta as any).audioCodec || meta.audio_codec || '').toLowerCase();

    if (aCodec.includes('atmos')) {
        badges.push('ATMOS');
    }

    if (channels.includes('7.1') || channels === '8' || channels.includes('8ch')) {
        badges.push('7.1');
    } else if (channels.includes('5.1') || channels === '6' || channels.includes('6ch')) {
        badges.push('5.1');
    } else if (channels.includes('stereo') || channels.includes('2ch') || channels === '2') {
        badges.push('STEREO');
    }

    return badges;
}
