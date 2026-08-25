import { createRoute } from 'honox/factory';
import { AppShell } from '@/components/AppShell';

export default createRoute((c) => {
  const treeId = c.req.param('treeId');

  return c.render(
    <AppShell branded={true} title="Family canvas" subtitle={`Tree ${treeId}`}>
      {/*
        The canvas island mounts here in Phase 2. It is the only owner of canvas state;
        the inspector and draft panels talk to it through the focus-bus.
      */}
      <div className="flex h-full min-h-0 items-center justify-center">
        <p className="text-muted-foreground text-sm">Canvas island not yet mounted.</p>
      </div>
    </AppShell>,
    { title: 'Canvas' },
  );
});
