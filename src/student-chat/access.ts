export function canUseDigiLearnChat(isAdmin: boolean, isModerator: boolean): boolean {
  return isAdmin || !isModerator;
}