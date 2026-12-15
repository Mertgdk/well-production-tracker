import { useComputedColorScheme } from '@mantine/core'
import { latLngBounds } from 'leaflet'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { Well } from '../api/types'

export interface MapMarker {
  well: Well
  color: string
  label?: string // ör. rotadaki durak numarası
  emphasized?: boolean
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join(';')
  useEffect(() => {
    if (points.length > 0) map.fitBounds(latLngBounds(points), { padding: [30, 30], maxZoom: 12 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])
  return null
}

export function WellMap({ markers, route, routeColor = '#eb6834', height = 420, onSelect }: {
  markers: MapMarker[]
  route?: [number, number][]
  routeColor?: string
  height?: number
  onSelect?: (well: Well) => void
}) {
  const dark = useComputedColorScheme('light') === 'dark'
  const points = markers.map((m) => [m.well.latitude, m.well.longitude] as [number, number])

  return (
    <MapContainer
      center={[37.85, 40.0]} zoom={7} scrollWheelZoom={false}
      style={{ height, width: '100%', borderRadius: 8, zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        className={dark ? 'map-tiles-dark' : undefined}
      />
      <FitBounds points={points} />
      {route && route.length > 1 && (
        <Polyline positions={route} pathOptions={{ color: routeColor, weight: 4, opacity: 0.85 }} />
      )}
      {markers.map((m) => (
        <CircleMarker
          key={m.well.id}
          center={[m.well.latitude, m.well.longitude]}
          radius={m.emphasized ? 10 : 7}
          pathOptions={{ color: dark ? '#1a1a19' : '#ffffff', weight: 2, fillColor: m.color, fillOpacity: 0.95 }}
          eventHandlers={onSelect ? { click: () => onSelect(m.well) } : undefined}
        >
          <Tooltip direction="top" offset={[0, -6]} permanent={!!m.label}>
            {m.label ? `${m.label}. ${m.well.name}` : `${m.well.name} - ${m.well.fieldName}`}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
