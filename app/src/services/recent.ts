import AsyncStorage from '@react-native-async-storage/async-storage';

/** Recently opened resources, stored on-device per user (ids only). */
const key = (userId: string) => `ummabot.recentResources.${userId}`;

export async function getRecentResources(userId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export async function pushRecentResource(userId: string, id: string) {
  const list = (await getRecentResources(userId)).filter((x) => x !== id);
  list.unshift(id);
  await AsyncStorage.setItem(key(userId), JSON.stringify(list.slice(0, 6))).catch(() => undefined);
}

export async function clearRecentResources(userId: string) {
  await AsyncStorage.removeItem(key(userId)).catch(() => undefined);
}
