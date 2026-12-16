(() => {
    document.querySelectorAll('[data-video-group]').forEach(group => {
        const videos = [...group.querySelectorAll('video')];
        const first = videos[0];
        const button = group.querySelector('button');
        const status = group.querySelector('[role="status"]');
        let mode = 'idle';
        let resumeTime = 0;
        let session = 0;
        let prepared = false;
        let pending;

        function setMode(next) {
            mode = next;
            button.textContent = next === 'loading' ? button.dataset.loading :
                next === 'playing' ? button.dataset.pause : button.dataset.play;
            button.hidden = false;
            group.classList.toggle('playing-together', next !== 'idle');
        }

        function pauseAll(rewind) {
            session++;
            pending?.abort();
            pending = null;
            if (rewind) resumeTime = 0;
            else if (mode === 'playing') resumeTime = first.currentTime;
            setMode('idle');
            videos.forEach(video => video.pause());
        }

        // A fast close/reopen can coalesce two native toggle events.
        const disclosure = new MutationObserver(() => {
            if (!group.open) pauseAll(false);
        });
        disclosure.observe(group, { attributes: true, attributeFilter: ['open'] });

        button.addEventListener('click', async () => {
            if (mode !== 'idle') {
                pauseAll(false);
                return;
            }
            const run = ++session;
            status.hidden = true;
            try {
                // Wait for all four short files before starting the shared clock.
                // Individual playback keeps the original streaming URL until then.
                if (!prepared) {
                    setMode('loading');
                    videos.forEach(video => video.pause());
                    pending = new AbortController();
                    const {signal} = pending;
                    const files = await Promise.all(videos.map(async video => {
                        const response = await fetch(video.src, {signal});
                        if (!response.ok) throw new Error('Video unavailable');
                        return response.blob();
                    }));
                    if (session !== run) return;
                    pending = null;
                    videos.forEach((video, i) => {
                        video.src = URL.createObjectURL(files[i]);
                    });
                    prepared = true;
                }
                setMode('playing');
                await Promise.all(videos.map(video => {
                    video.muted = true;
                    video.currentTime = resumeTime;
                    return video.play();
                }));
                if (run !== session) return;
                const time = Math.min(...videos.map(video => video.currentTime));
                videos.forEach(video => {
                    if (video.currentTime - time > 0.065) video.currentTime = time;
                });
            } catch (error) {
                if (run !== session) return;
                pauseAll(true);
                status.hidden = false;
            }
        });

        first.addEventListener('timeupdate', () => {
            if (mode !== 'playing' || first.seeking || first.readyState < 2) return;
            videos.slice(1).forEach(video => {
                if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - first.currentTime) > 0.13) {
                    video.currentTime = first.currentTime;
                }
            });
        });
        videos.forEach(video => {
            video.addEventListener('pause', () => {
                if (mode === 'playing' && video.paused) pauseAll(video.ended || video.duration - video.currentTime < 0.12);
            });
            video.addEventListener('play', () => {
                if (!group.open) {
                    video.pause();
                    return;
                }
                if (mode === 'loading') {
                    session++;
                    pending?.abort();
                    pending = null;
                    setMode('idle');
                }
                if (mode === 'idle') resumeTime = 0;
            });
        });
        setMode('idle');
    });
})();
