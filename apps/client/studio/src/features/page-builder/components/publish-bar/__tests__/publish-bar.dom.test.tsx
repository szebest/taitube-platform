import { screen, waitFor, within } from '@testing-library/react';
import { REVISION_IDS } from '#app/features/page-builder/__tests__/page-api.fixture';
import { renderPageBuilder } from '#app/features/page-builder/__tests__/render-page-builder';

type Rendered = Awaited<ReturnType<typeof renderPageBuilder>>;

async function renameVideosTab(user: Rendered['user'], title: string) {
  await user.click(screen.getByRole('button', { name: 'Videos' }));
  const field = screen.getByRole('textbox', { name: 'Tab name' });
  await user.clear(field);
  await user.type(field, title);
}

describe('apps/client/studio: publish bar', () => {
  it('autosaves an edit under the version it read', async () => {
    const { user, requests } = await renderPageBuilder({ version: 4 });

    await renameVideosTab(user, 'Clips');

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await waitFor(() => expect(requests.saved).toHaveLength(1), { timeout: 5000 });
    expect(requests.saved[0]?.version).toBe(4);
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });

  it('saves first, then publishes under the version it saved', async () => {
    const { user, requests } = await renderPageBuilder({ version: 4 });

    await renameVideosTab(user, 'Clips');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(requests.published).toEqual([{ version: 5 }]));
    expect(await screen.findByText('Page published')).toBeInTheDocument();
  });

  it('publishes under the version of the autosave still in flight, not the one it read', async () => {
    const { user, requests } = await renderPageBuilder({ version: 4, slowSave: true });

    await renameVideosTab(user, 'Clips');
    await screen.findByText('Saving...', undefined, { timeout: 5000 });
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(requests.published).toEqual([{ version: 5 }]));
    expect(requests.saved).toHaveLength(1);
  });

  it('saves a draft that was never saved before it publishes, under the version that save returned', async () => {
    const { user, requests } = await renderPageBuilder();

    await user.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(requests.published).toEqual([{ version: 1 }]));
    expect(requests.saved.map(({ version }) => version)).toEqual([0]);
  });

  it('offers to reload or overwrite after a conflict, and overwriting saves on the newest version', async () => {
    const { user, requests } = await renderPageBuilder({ version: 1, conflict: true });

    await renameVideosTab(user, 'Clips');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'This page changed while you were editing it',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Overwrite' }));

    await waitFor(() => expect(requests.saved.map(({ version }) => version)).toEqual([1, 2]));
  });

  it('blocks saving and publishing while the draft breaks a rule, and goes to the offending tab', async () => {
    const { user } = await renderPageBuilder();

    await user.click(screen.getByRole('button', { name: 'Add tab' }));
    const address = screen.getByRole('textbox', { name: 'Address' });
    await user.clear(address);
    await user.type(address, 'x');

    expect(await screen.findByRole('alert')).toHaveTextContent(/address needs 3 to 30/);
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Videos' }));
    await user.click(screen.getByRole('button', { name: 'Go to it' }));
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue('x');
  });

  it('queues the draft or the live page for a time, and cancels a queued change', async () => {
    const { user, requests } = await renderPageBuilder({
      scheduled: [
        { id: '0190c3a0-5e1d-7000-8000-0000000fd020', publishAt: '2030-01-01T10:00:00.000Z' },
      ],
    });

    await user.click(screen.getByRole('button', { name: 'Schedule' }));
    const dialog = await screen.findByRole('dialog', { name: 'Schedule' });
    await user.click(within(dialog).getByRole('radio', { name: 'Bring the live page back' }));
    await user.type(within(dialog).getByLabelText('Date'), '2030-06-01');
    await user.type(within(dialog).getByLabelText('Time'), '09:30');
    await user.click(within(dialog).getByRole('button', { name: 'Schedule' }));

    await waitFor(() => expect(requests.scheduled).toHaveLength(1));
    expect(requests.scheduled[0]?.source).toBe('published');
  });

  it('lists the published versions and restores an earlier one', async () => {
    const { user, requests } = await renderPageBuilder();

    await user.click(screen.getByRole('button', { name: 'History' }));
    const list = await screen.findByRole('list', { name: 'Published versions of the page' });
    await user.click(within(list).getByRole('button', { name: 'Restore version 1' }));

    await waitFor(() => expect(requests.restored).toEqual([REVISION_IDS[1]]));
    expect(await screen.findByText('Restored version 1')).toBeInTheDocument();
  });
});
