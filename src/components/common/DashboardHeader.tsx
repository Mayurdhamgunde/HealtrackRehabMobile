import React, {useState} from 'react';
import {
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AppDrawerModal from './AppDrawerModal';

interface Props {
  unreadNotificationCount?: number;
  onNotificationPress?: () => void;
}

export default function DashboardHeader({
  unreadNotificationCount = 0,
  onNotificationPress,
}: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [isDropdownVisible, setDropdownVisible] = useState(false);

  return (
    <View style={styles.wrapper}>
      {/* Black Status Bar background */}
      <View style={[styles.topInset, {height: insets.top}]} />

      <StatusBar
        barStyle="light-content"
        {...({
          backgroundColor: '#000000',
          translucent: Platform.OS === 'android',
        } as any)}
      />

      {/* ── Main Top Bar ── */}
      <View style={styles.dashboardHeader}>
        {/* Left: Logo + Version */}
        <View style={styles.logoContainer}>
          <Image
            source={require('@/assets/healtrack_logo1.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.versionText}>v0.8</Text>
        </View>

        {/* Right: Notifications + Hamburger Menu */}
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.notificationButton}
            onPress={
              onNotificationPress || (() => navigation.navigate('Notifications'))
            }
            activeOpacity={0.7}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <Icon name="bell-outline" size={24} color="#FFFFFF" />
            {unreadNotificationCount > 0 && (
              <View style={styles.notificationBadge}>
                <Text style={styles.notificationBadgeText}>
                  {unreadNotificationCount > 99
                    ? '99+'
                    : unreadNotificationCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setDropdownVisible(prev => !prev)}
            activeOpacity={0.7}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <Icon name="menu" size={26} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <AppDrawerModal
        visible={isDropdownVisible}
        onClose={() => setDropdownVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    zIndex: 1000,
  },
  topInset: {
    backgroundColor: '#000000',
  },
  dashboardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 15,
    backgroundColor: '#007B8E',
    borderBottomWidth: 1,
    borderBottomColor: '#FFFFFF',
    borderTopColor: '#FFFFFF',
    borderTopWidth: 1,
  },
  logoContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoImage: {
    width: 110,
    height: 35,
  },
  versionText: {
    position: 'absolute',
    bottom: 1,
    right: -12,
    color: '#FFFFFF',
    fontSize: 10,
    opacity: 0.8,
    fontWeight: 'bold',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  notificationButton: {
    marginRight: 16,
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  menuButton: {
    alignItems: 'flex-end',
  },
});
