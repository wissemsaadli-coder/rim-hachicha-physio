import { Image } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useBrand } from '@/session/ClinicContext';

/** The clinic's logo, or the product's mark in the clinic's colour. */
export function Logo({ size = 40 }: { size?: number }) {
  const { logo, colors } = useBrand();
  if (logo) return <Image source={{ uri: logo }} style={{ width: size, height: size, borderRadius: size * 0.2 }} resizeMode="contain" accessibilityIgnoresInvertColors />;
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Rect width="200" height="200" rx="44" fill={colors[700]} />
      <Circle cx="122" cy="46" r="17" fill="#f59e0b" />
      <G fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="15">
        <Path d="M44 84Q96 92 150 72" />
        <Path d="M112 86Q104 112 94 128" />
        <Path d="M94 128 66 164" />
        <Path d="M94 128Q124 132 136 162" />
      </G>
    </Svg>
  );
}
