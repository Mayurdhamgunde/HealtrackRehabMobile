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
import {useAppSelector} from '@/app/store/hooks';
import AppDrawerModal from './AppDrawerModal';

interface Props {
  screenName: string;
  showBackButton?: boolean;
}

export default function BackTopTab({
  screenName,
  showBackButton = true,
}: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector(state => state.session.user);
  const [isDropdownVisible, setDropdownVisible] = useState(false);

  const photoUri = user?.doctorPhoto;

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
      <View style={styles.header}>
        <View style={styles.leftSection}>
          {showBackButton && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation.navigate('Main', {screen: 'Home'});
                }
              }}
              activeOpacity={0.7}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <Icon name="chevron-left" size={26} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          <View style={styles.logoContainer}>
            <Image
              source={require('@/assets/healtrack_logo1.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.versionText}>v0.8</Text>
          </View>
        </View>

        <View style={styles.rightSection}>
          <Text
            style={styles.screenNameText}
            numberOfLines={1}
            ellipsizeMode="tail">
            {screenName}
          </Text>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => setDropdownVisible(prev => !prev)}
            activeOpacity={0.7}
            hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
            {photoUri ? (
              <Image source={{uri: photoUri}} style={styles.profilePhoto} />
            ) : (
              <Image
                source={require('@/assets/profile.png')}
                style={styles.profilePhoto}
              />
            )}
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
  header: {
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
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  backButton: {
    marginRight: 4,
    marginLeft: -4,
  },
  logoContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 16,
  },
  logoImage: {
    width: 104,
    height: 34,
  },
  versionText: {
    position: 'absolute',
    bottom: 1,
    right: 0,
    color: '#FFFFFF',
    fontSize: 10,
    opacity: 0.85,
    fontWeight: 'bold',
  },
  rightSection: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginLeft: 10,
  },
  screenNameText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
    marginRight: 10,
    flexShrink: 1,
    textAlign: 'right',
  },
  profileButton: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  profilePhoto: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.2,
    borderColor: '#C6EFF5',
  },
});
