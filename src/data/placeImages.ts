import alexMorganAvatarImg from '../assets/images/alex_morgan_avatar_1794802788494.jpg';
import centralLibraryImg from '../assets/images/central_library_1794802787611.jpg';
import focusRoomImg from '../assets/images/focus_room_coworking_1794802788423.jpg';
import oakBeanCafeImg from '../assets/images/oak_bean_cafe_1794802786857.jpg';
import greenhouseImg from '../assets/images/the_greenhouse_1794802787714.jpg';

export const PLACE_IMAGES = {
  avatar: alexMorganAvatarImg,
  library: centralLibraryImg,
  coworking: focusRoomImg,
  cafe: oakBeanCafeImg,
  atrium: greenhouseImg,
};

export function getFallbackImageForPlace(label: string): string {
  const lower = label.toLowerCase();
  if (
    lower.includes('library') ||
    lower.includes('reading') ||
    lower.includes('archive') ||
    lower.includes('annex')
  ) {
    return PLACE_IMAGES.library;
  }
  if (lower.includes('cowork') || lower.includes('studio') || lower.includes('focus room')) {
    return PLACE_IMAGES.coworking;
  }
  if (
    lower.includes('book') ||
    lower.includes('greenhouse') ||
    lower.includes('atrium') ||
    lower.includes('botanical')
  ) {
    return PLACE_IMAGES.atrium;
  }
  return PLACE_IMAGES.cafe;
}
