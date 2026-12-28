# Before you redeploy: rescue data from the old container

The old `docker-compose.yaml` mounted its volume at `/pb/pb_data`, but the image
stores its database in `/pocketbase/data`. So anything saved so far exists **only
inside the old container**, and the named volume is probably empty. A redeploy
replaces that container and deletes the data for good.

Until step 4 is done: don't press Deploy, Redeploy, Stop or Delete in Dokploy, don't
run `docker compose down`, `docker rm` or any `docker ... prune`, and turn off
**Auto Deploy** on both the frontend and the PocketBase service, so that a push or
merge can't trigger a deployment.

Run the commands on the server over SSH. Steps 1 and 2 change nothing.

## 1. Find the old container

```bash
docker ps -a --filter volume=/pb/pb_data --format '{{.Names}}  {{.Image}}  {{.Status}}'
```

This includes stopped containers. If it prints nothing, look for others:

```bash
docker ps -a | grep -i pocketbase
```

If there is no container at all, its data is already gone. Check the volumes
(`docker volume ls | grep -i -E 'pocketbase|pb_data'`) before going to step 5.

If there are several, do steps 2 to 4 for each, with a different `BACKUP` folder.

## 2. See whether it holds data

Put the name from step 1 here. Later commands reuse these variables, so stay in the
same SSH session.

```bash
OLD=name-from-step-1
```

```bash
BACKUP=~/manhwa-shelf-rescue
```

```bash
docker inspect -f '{{range .Mounts}}{{.Destination}} <- {{.Name}}{{.Source}}{{println}}{{end}}' "$OLD"
```

Note the volume name next to `/pb/pb_data`. Step 5 needs it.

## 3. Copy the data out

Stop the container first so the database files are complete. Stopping keeps its data;
only removing it doesn't.

```bash
docker stop "$OLD"
```

```bash
mkdir -p "$BACKUP" && docker cp "$OLD":/pocketbase/data "$BACKUP"/data && docker cp "$OLD":/pb/pb_data "$BACKUP"/pb_data
```

```bash
ls -la "$BACKUP"/data "$BACKUP"/pb_data && du -sh "$BACKUP"/data
```

You want to see `data.db` in `data`, plus a `storage` folder if chapters were
downloaded. If `data.db` is in `pb_data` instead, use that folder in the steps below.

Count what was rescued:

```bash
docker run --rm --network none -v "$BACKUP"/data:/db:ro alpine/sqlite "file:/db/data.db?immutable=1" "PRAGMA integrity_check; SELECT 'users', count(*) FROM users; SELECT 'shelf', count(*) FROM shelf; SELECT 'chapterDownloads', count(*) FROM chapterDownloads; SELECT 'readingHistory', count(*) FROM readingHistory;"
```

The first line should be `ok`. "no such table" means the app's collections were never
created there. If every count is 0 there is nothing to restore: do step 4 anyway, then
skip to step 6.

## 4. Keep a second copy off the server

```bash
tar -czf "$BACKUP".tar.gz -C "$BACKUP" .
```

Then, on your own computer:

```bash
scp your-server:manhwa-shelf-rescue.tar.gz .
```

It contains accounts and password hashes, so keep it private. Keep it even after a
successful redeploy: a newer PocketBase upgrades the database in place, and the old
version may not be able to open it afterwards.

## 5. Put the data where the new setup reads it

Use the volume name from step 2.

```bash
VOLUME=name-from-step-2
```

This copies only if the volume is empty, and says so if it isn't:

```bash
docker run --rm --user 0 --network none -v "$VOLUME":/to -v "$BACKUP"/data:/from:ro --entrypoint sh adrianmusante/pocketbase:0.43.3 -c '[ -z "$(ls -A /to)" ] && cp -a /from/. /to/ && ls -la /to || echo "volume not empty, nothing copied"'
```

If it isn't empty, stop and compare its contents with `"$BACKUP"/pb_data` from step 3.

## 6. Redeploy

1. In Dokploy, check that the PocketBase service has `ADMIN_EMAIL` and
   `ADMIN_PASSWORD`, and optionally `ADMIN_NOTIFY_EMAIL`. The frontend needs the same
   login as `PB_ADMIN_EMAIL` and `PB_ADMIN_PASSWORD`.
2. Deploy PocketBase. `pocketbase-permissions` should show as exited with code 0;
   that's normal. `pocketbase` should turn healthy.
3. Check that it uses the same volume you filled:

   ```bash
   docker ps --filter volume="$VOLUME" --format '{{.Names}}  {{.Status}}'
   ```

4. Open the PocketBase dashboard and compare the record counts with step 3.
5. Deploy the frontend, sign in, and open a downloaded chapter.
6. Turn Auto Deploy back on if you want it.

If the counts are wrong, stop there. The backup from step 4 is still complete.
