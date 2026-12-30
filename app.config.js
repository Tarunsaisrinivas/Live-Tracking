module.exports = ({ config }) => ({
  ...config,
  platforms: ['ios', 'android'],
  plugins: [
    ...config.plugins,
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Share your position with the local trip map while using the app.',
      },
    ],
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }],
  ],
})
