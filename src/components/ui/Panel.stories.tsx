import type { Meta, StoryObj } from '@storybook/react-vite';
import { Activity } from 'lucide-react';
import { Panel, PanelHeader, SectionHeading } from './Panel';
import { ScrollArea } from './ScrollArea';

const meta: Meta<typeof Panel> = {
  title: 'UI/Panel',
  component: Panel,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Panel>;

export const WithHeaderAndScrollArea: Story = {
  render: () => (
    <Panel className="h-64 w-64 rounded-md">
      <PanelHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <Activity size={13} />
            Objects · BTC-USD
          </span>
        }
        onClose={() => {}}
      />
      <ScrollArea className="flex-1 p-2">
        <SectionHeading className="mb-1.5">Indicators</SectionHeading>
        <div className="flex flex-col gap-1">
          {Array.from({ length: 14 }, (_, i) => (
            <div
              key={i}
              className="rounded border border-[#2a2e39] bg-[#131722] px-2 py-1 text-xs text-[#e0e3eb]"
            >
              EMA ({(i + 1) * 8})
            </div>
          ))}
        </div>
      </ScrollArea>
    </Panel>
  ),
};
