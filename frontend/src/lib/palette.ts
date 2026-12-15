import { useComputedColorScheme } from '@mantine/core'

// Doğrulanmış kategorik palet (sabit sıra), açık ve koyu tema için ayrı tonlar.
// Renk varlığa bağlıdır: petrol hep 1., gaz 2., su 3. renktir.
const LIGHT = { s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a', critical: '#d03b3b', grid: '#e6e5e1', axis: '#52514e', surface: '#ffffff' }
const DARK = { s1: '#3987e5', s2: '#d95926', s3: '#199e70', critical: '#e66767', grid: '#383835', axis: '#c3c2b7', surface: '#242424' }

export type ChartPalette = typeof LIGHT

export function useChartPalette(): ChartPalette {
  return useComputedColorScheme('light') === 'dark' ? DARK : LIGHT
}
