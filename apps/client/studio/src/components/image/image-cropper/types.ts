import type { BannerTarget } from '@vp/domain';
import type { ChannelImageKind } from '@vp/input-rules';

export type ImageCropperKind = ChannelImageKind;
export type ImageCropperTarget = 'avatar' | BannerTarget;
export type ImageCropperStatus = 'editing' | 'queued' | 'ready' | 'failed';
