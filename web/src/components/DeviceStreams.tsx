import { Badge, Card, Group, SegmentedControl, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconCar, IconUserScan } from '@tabler/icons-react';
import { useState } from 'react';
import { Device, deviceInfo } from '../api';
import { WebRTCPlayer } from './WebRTCPlayer';

type View = 'both' | 'overlay' | 'clean';

/** A device's live video: clean and overlay streams side by side, or one of them. */
export function DeviceStreams({ device }: { device: Device }) {
  const st = device.status ?? {};
  const info = deviceInfo(device);
  // PicoCam: the light stream starts fast and is H.264 by default, which every browser plays. Two streams at once help nobody.
  const [view, setView] = useState<View>(info.picocam ? 'overlay' : 'both');
  const ratio = st.width && st.height ? st.width / st.height : 16 / 9;
  const Icon = device.profile === 'face' ? IconUserScan : IconCar;
  return (
    <Card withBorder radius="md" padding="md">
      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap">
          <Group gap="xs">
            <Icon size={20} />
            <Text fw={600}>{info.name}</Text>
            <Badge color={device.online ? 'teal' : 'red'} variant="dot">
              {device.online ? 'online' : 'offline'}
            </Badge>
            <Badge variant="light" color={info.color}>{info.kind}</Badge>
            {device.online && st.stream_fps !== undefined && (
              <Text size="xs" c="dimmed">
                {st.stream_fps?.toFixed(0)} fps · AI {st.ai_fps?.toFixed(1)} fps
              </Text>
            )}
          </Group>
          <SegmentedControl
            size="xs"
            value={view}
            onChange={(v) => setView(v as View)}
            aria-label="Stream"
            data={[
              ...(info.picocam ? [] : [{ label: 'Side by side', value: 'both' }]),
              { label: info.second, value: 'overlay' },
              { label: info.first, value: 'clean' },
            ]}
          />
        </Group>
        <SimpleGrid cols={{ base: 1, md: view === 'both' ? 2 : 1 }}>
          {view !== 'clean' && (
            <Stack gap={4}>
              {view === 'both' && <Text size="xs" c="dimmed">{info.second}</Text>}
              <WebRTCPlayer path={device.overlay_path} ratio={ratio} />
            </Stack>
          )}
          {view !== 'overlay' && (
            <Stack gap={4}>
              {view === 'both' && <Text size="xs" c="dimmed">{info.first}</Text>}
              <WebRTCPlayer path={device.clean_path} ratio={ratio} />
            </Stack>
          )}
        </SimpleGrid>
      </Stack>
    </Card>
  );
}
