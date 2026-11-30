import { axeViolations } from '@kit/web-testing/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '#app/__tests__/providers';
import { stubColumnGeometry } from '#app/__tests__/row-geometry';
import { TabStrip, type TabStripRootProps } from '../index';

function renderStrip(props: Partial<TabStripRootProps> = {}) {
  const onValueChange = vi.fn();
  const onReorder = vi.fn();
  const onAdd = vi.fn();
  render(
    <TabStrip.Root
      aria-label="Tabs"
      ids={['home', 'videos', 'about']}
      value="videos"
      onValueChange={onValueChange}
      onReorder={onReorder}
      {...props}
    >
      <TabStrip.Tab id="home" label="Home" />
      <TabStrip.Tab id="videos" label="Videos" hidden />
      <TabStrip.Tab id="about" label="About" />
      <TabStrip.Add onClick={onAdd}>Add tab</TabStrip.Add>
    </TabStrip.Root>,
    { wrapper: AppProviders }
  );
  return { onValueChange, onReorder, onAdd };
}

describe('apps/client/studio: TabStrip', () => {
  beforeEach(stubColumnGeometry);

  it('marks the selected tab, names a hidden one and selects on a press', async () => {
    const { onValueChange, onAdd } = renderStrip();

    expect(screen.getByRole('button', { name: 'Videos' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Hidden')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'About' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));

    expect(onValueChange).toHaveBeenCalledWith('about');
    expect(onAdd).toHaveBeenCalledOnce();
    expect(await axeViolations()).toEqual([]);
  });

  it('moves a tab right with the keyboard and reports the new order once, on drop', async () => {
    const { onReorder } = renderStrip();

    await userEvent.click(screen.getByRole('button', { name: 'Reorder Home' }));
    await userEvent.keyboard('[Space]{ArrowRight}');
    await userEvent.keyboard('[Space]');

    expect(onReorder).toHaveBeenCalledExactlyOnceWith(['videos', 'home', 'about']);
  });
});
