"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { useToast } from "~/components/ui/toast";
import * as TableUI from "~/components/ui/table";
import { ArrowLeftIcon, PlusIcon } from "~/components/layout/icon-renders";
import { UnsavedChangesBar } from "~/components/backend/unsaved-changes-bar";
import { useConfirmClick } from "~/components/backend/use-confirm-click";

export function StorageRoomsAdminPanel() {
  const utils = api.useUtils();
  const toast = useToast();
  const router = useRouter();

  const [newRoomName, setNewRoomName] = useState("");
  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [baselineName, setBaselineName] = useState("");
  const { isConfirming: isConfirmingDelete, confirmOrRun: confirmOrRunDelete } = useConfirmClick({
    resetKey: expandedRoomId,
  });

  const roomsQuery = api.storageRoom.backendList.useInfiniteQuery(
    { limit: 100 },
    { getNextPageParam: (lastPage) => lastPage.nextCursor },
  );

  const roomItems = useMemo(
    () =>
      [...(roomsQuery.data?.pages.flatMap((page) => page.items) ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [roomsQuery.data],
  );

  const invalidateRooms = () =>
    Promise.all([
      utils.storageRoom.backendList.invalidate(),
      utils.storageRoom.list.invalidate(),
      utils.storageRoom.listAccessible.invalidate(),
      utils.storageRoom.byId.invalidate(),
    ]);

  const createRoomMutation = api.storageRoom.backendCreate.useMutation({
    onSuccess: async () => {
      await invalidateRooms();
      setNewRoomName("");
      toast.success("Lager erstellt.");
    },
  });
  const updateRoomMutation = api.storageRoom.backendUpdate.useMutation({
    onSuccess: async () => {
      await Promise.all([invalidateRooms(), utils.storageLocation.backendList.invalidate()]);
      toast.success("Lager aktualisiert.");
    },
  });
  const deleteRoomMutation = api.storageRoom.backendDelete.useMutation({
    onSuccess: async () => {
      await Promise.all([
        invalidateRooms(),
        utils.storageLocation.backendList.invalidate(),
        utils.storageLocation.list.invalidate(),
      ]);
      setExpandedRoomId(null);
      setEditName("");
      setBaselineName("");
      toast.success("Lager gelöscht.");
    },
  });

  const trimmedNewName = newRoomName.trim();
  const canCreate = trimmedNewName.length > 0 && !createRoomMutation.isPending;
  const createRoom = () => {
    if (!canCreate) return;
    createRoomMutation.mutate({ name: trimmedNewName });
  };

  const trimmedEditName = editName.trim();
  const isExpandedDirty = Boolean(expandedRoomId) && trimmedEditName !== baselineName.trim();
  const expandedRoom = roomItems.find((room) => room.id === expandedRoomId);

  return (
    <Card className="rounded-2xl bg-transparent">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-foreground">Lager</h2>
        </div>
        <Button
          type="button"
          variant="glass"
          className="!w-auto"
          onClick={() => router.push("/backend/storage/locations")}
        >
          <span className="mr-2 inline-flex [&_svg]:h-4 [&_svg]:w-4">
            <ArrowLeftIcon />
          </span>
          Zu den Lagerplätzen
        </Button>
      </div>

      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          createRoom();
        }}
      >
        <label className="min-w-64 flex-1 text-sm text-muted-foreground">
          Neues Lager
          <Input
            value={newRoomName}
            onChange={(event) => setNewRoomName(event.target.value)}
            placeholder="Name des Lagers"
            maxLength={120}
            variant="default"
            className="mt-1"
          />
        </label>
        <button
          type="submit"
          disabled={!canCreate}
          className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="mr-2 inline-flex [&_svg]:h-4 [&_svg]:w-4">
            <PlusIcon />
          </span>
          {createRoomMutation.isPending ? "Erstellt..." : "Lager erstellen"}
        </button>
      </form>

      <div className="overflow-x-auto rounded-md">
        <TableUI.Table>
          <TableUI.TableHeader>
            <tr>
              <TableUI.TableHead>Name</TableUI.TableHead>
              <TableUI.TableHead>Lagerplätze</TableUI.TableHead>
            </tr>
          </TableUI.TableHeader>
          <TableUI.TableBody>
            {roomsQuery.isLoading ? (
              <tr>
                <TableUI.TableCell colSpan={2} className="text-muted-foreground">
                  Lager werden geladen...
                </TableUI.TableCell>
              </tr>
            ) : null}
            {roomsQuery.error ? (
              <tr>
                <TableUI.TableCell colSpan={2} className="text-destructive">
                  Lager konnten nicht geladen werden.
                </TableUI.TableCell>
              </tr>
            ) : null}
            {!roomsQuery.isLoading && !roomsQuery.error && roomItems.length === 0 ? (
              <tr>
                <TableUI.TableCell colSpan={2} className="text-sm italic text-muted-foreground/80">
                  Noch keine Lager angelegt.
                </TableUI.TableCell>
              </tr>
            ) : null}
            {roomItems.map((room) => {
              const isExpanded = expandedRoomId === room.id;
              const locationCount = room._count.storageLocations;
              return (
                <Fragment key={room.id}>
                  <TableUI.TableRow
                    onClick={() => {
                      const next = isExpanded ? null : room.id;
                      setExpandedRoomId(next);
                      setEditName(next ? room.name : "");
                      setBaselineName(next ? room.name : "");
                    }}
                  >
                    <TableUI.TableCell className="font-medium text-foreground">{room.name}</TableUI.TableCell>
                    <TableUI.TableCell className="text-muted-foreground">{locationCount}</TableUI.TableCell>
                  </TableUI.TableRow>

                  <TableUI.TableExpandableRow
                    open={isExpanded}
                    colSpan={2}
                    rowClassName="bg-muted/30"
                    cellClassName="min-w-0 align-top px-1 py-5"
                    contentClassName="!p-0"
                  >
                    {isExpanded ? (
                      <div className="flex min-w-0 flex-col gap-3 px-4">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <label className="text-xs text-muted-foreground">
                            Name
                            <Input
                              value={editName}
                              maxLength={120}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => setEditName(event.target.value)}
                              variant="title"
                            />
                          </label>
                          <div className="flex items-end justify-end">
                            <Button
                              type="button"
                              variant="destructive"
                              className="!w-36"
                              onClick={(event) => {
                                event.stopPropagation();
                                if (deleteRoomMutation.isPending) return;
                                confirmOrRunDelete(() => deleteRoomMutation.mutate({ id: room.id }));
                              }}
                              disabled={deleteRoomMutation.isPending}
                            >
                              {deleteRoomMutation.isPending
                                ? "Löscht..."
                                : isConfirmingDelete
                                  ? "Nochmal klicken"
                                  : "Löschen"}
                            </Button>
                          </div>
                        </div>
                        {locationCount > 0 ? (
                          <p className="text-xs text-muted-foreground">
                            Beim Löschen werden auch die {locationCount} Lagerplätze dieses Lagers entfernt;
                            zugeordnete Produkte verlieren ihren Lagerplatz.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </TableUI.TableExpandableRow>
                </Fragment>
              );
            })}
          </TableUI.TableBody>
        </TableUI.Table>
      </div>

      {roomsQuery.hasNextPage ? (
        <div className="mt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => void roomsQuery.fetchNextPage()}
            disabled={roomsQuery.isFetchingNextPage}
          >
            {roomsQuery.isFetchingNextPage ? "Lade mehr..." : "Mehr laden"}
          </Button>
        </div>
      ) : null}

      <UnsavedChangesBar
        open={isExpandedDirty}
        title={expandedRoom?.name ?? "Lager"}
        onReset={() => setEditName(baselineName)}
        onSave={() => {
          if (!expandedRoom || updateRoomMutation.isPending || !trimmedEditName) return;
          updateRoomMutation.mutate(
            { id: expandedRoom.id, name: trimmedEditName },
            { onSuccess: () => setBaselineName(trimmedEditName) },
          );
        }}
        saveDisabled={!trimmedEditName || updateRoomMutation.isPending}
        resetDisabled={updateRoomMutation.isPending}
        saveLabel={updateRoomMutation.isPending ? "Speichert..." : "Speichern"}
      />
    </Card>
  );
}
