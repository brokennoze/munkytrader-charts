import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SegmentedControl } from './SegmentedControl';

const meta: Meta<typeof SegmentedControl> = {
  title: 'UI/SegmentedControl',
  component: SegmentedControl,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof SegmentedControl>;

function SegmentedDemo({ fullWidth }: { fullWidth?: boolean }) {
  const [tab, setTab] = useState<'builtin' | 'favorites' | 'scripts'>('builtin');
  return (
    <div className={fullWidth ? 'w-64 p-4' : 'p-4'}>
      <SegmentedControl
        fullWidth={fullWidth}
        ariaLabel="Indicator category"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'builtin', label: 'Built-in' },
          { value: 'favorites', label: 'Favorites' },
          { value: 'scripts', label: 'Scripts' },
        ]}
      />
    </div>
  );
}

export const Default: Story = {
  render: () => <SegmentedDemo />,
};

export const FullWidth: Story = {
  render: () => <SegmentedDemo fullWidth />,
};
