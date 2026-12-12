import {request} from './api.js';
import {probeRequest, setMediaDown} from './media.js';

// 图样探活：先确认媒体通道是否真的恢复（探活端点本身也会随图样通道
// 返回 503），再核对这张卡在当前所看刊期里仍是获准图文卡且随刊封存了
// 图样述要。两者都满足才回切原图；若通道仍不可用，保持述要降级。
export async function probeArt(version, section, id, current = () => true) {
  try {
    const result = await request(probeRequest(version, section, id).slice('/api/'.length));
    const usable = Boolean(result.ok && result.version === version && result.section === section &&
      result.id === id && result.mode === 'image' && result.artwork);
    // 迟到的探活若已不属于当前所看刊段，只回报结果，不改变会话状态，
    // 也不解除降级；回切只发生在调用方仍处当前刊段时。
    if (!current()) return false;
    if (usable) setMediaDown(false);
    return usable;
  } catch {
    if (current()) setMediaDown(true);
    return false;
  }
}
