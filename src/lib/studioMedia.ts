import studioWorkstationImg from '../assets/images/studio_workstation_pc_1796472561397.webp';
import studioComponentsImg from '../assets/images/studio_pc_components_1796472587629.webp';
import studioLaptopImg from '../assets/images/studio_pro_laptop_1796472564107.webp';
import studioMonitorImg from '../assets/images/studio_ultrawide_monitor_1796472563674.webp';
import studioKeyboardImg from '../assets/images/studio_mechanical_keyboard_1796472564152.webp';
import studioMouseImg from '../assets/images/studio_ergonomic_mouse_1796472565428.webp';
import studioPenDisplayImg from '../assets/images/studio_pen_display_1796472564308.webp';
import studioCreatorAvImg from '../assets/images/studio_creator_av_1796472564637.webp';
import studioPowerDockImg from '../assets/images/studio_power_dock_1796472564683.webp';
import studioMobileImg from '../assets/images/studio_mobile_ecosystem_1796472565555.webp';

export type StudioVisualKind =
  | 'workstation'
  | 'components'
  | 'laptop'
  | 'monitor'
  | 'keyboard'
  | 'mouse'
  | 'tablet'
  | 'audio'
  | 'camera'
  | 'power'
  | 'mobile';

export const STUDIO_MEDIA_IMAGES: Record<StudioVisualKind, string> = {
  workstation: studioWorkstationImg,
  components: studioComponentsImg,
  laptop: studioLaptopImg,
  monitor: studioMonitorImg,
  keyboard: studioKeyboardImg,
  mouse: studioMouseImg,
  tablet: studioPenDisplayImg,
  audio: studioCreatorAvImg,
  camera: studioCreatorAvImg,
  power: studioPowerDockImg,
  mobile: studioMobileImg,
};

export function resolveStudioVisualKind(
  swapGroup: string,
  category = '',
  subcategory = '',
  name = ''
): StudioVisualKind {
  const key = `${swapGroup} ${category} ${subcategory} ${name}`.toLowerCase();

  if (
    key.includes('ai_gpu') ||
    key.includes('nvme') ||
    key.includes('ddr5') ||
    key.includes('core pc components') ||
    key.includes('graphics card') ||
    key.includes('storage (ssd') ||
    key.includes('memory (ram')
  ) {
    return 'components';
  }
  if (
    key.includes('laptop') ||
    key.includes('ultrabook') ||
    key.includes('notebook') ||
    key.includes('creatorbook') ||
    key.includes('apex blade') ||
    key.includes('sleeve') ||
    key.includes('messenger bag') ||
    key.includes('laptop_bag')
  ) {
    return 'laptop';
  }
  if (key.includes('monitor') || key.includes('display') || key.includes('triscreen') || key.includes('arm')) {
    if (key.includes('pen display') || key.includes('drawing tablet') || key.includes('canvaspro')) {
      return 'tablet';
    }
    return 'monitor';
  }
  if (key.includes('keyboard')) {
    return 'keyboard';
  }
  if (key.includes('mouse')) {
    return 'mouse';
  }
  if (key.includes('tablet') || key.includes('stylus') || key.includes('pen') || key.includes('drawing')) {
    if (key.includes('slatetab') || key.includes('mobile_tablet') || key.includes('mobile, tablets')) {
      return 'mobile';
    }
    return 'tablet';
  }
  if (key.includes('webcam') || key.includes('light') || key.includes('camera')) {
    return 'camera';
  }
  if (key.includes('mic') || key.includes('headset') || key.includes('audio')) {
    if (key.includes('earbuds') || key.includes('mobile_power_audio')) {
      return 'mobile';
    }
    return 'audio';
  }
  if (key.includes('phone') || key.includes('watch') || key.includes('case') || key.includes('mobile_')) {
    return 'mobile';
  }
  if (key.includes('ups') || key.includes('dock') || key.includes('power') || key.includes('hub')) {
    return 'power';
  }
  return 'workstation';
}
