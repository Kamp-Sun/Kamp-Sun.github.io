(() => {
    document.querySelectorAll('[data-video-group]').forEach(group => {
        const videos = [...group.querySelectorAll('video')];
        const first = videos[0];
        const button = group.querySelector('button');
        const status = group.querySelector('[role="status"]');
        let playing = false;
        let resumeTime = 0;
        let session = 0;

        function showButton() {
            button.textContent = playing ? button.dataset.pause : button.dataset.play;
            button.hidden = false;
            group.classList.toggle('playing-together', playing);
        }

        function pauseAll(rewind) {
            playing = false;
            session++;
            resumeTime = rewind ? 0 : first.currentTime;
            videos.forEach(video => video.pause());
            showButton();
        }

        button.addEventListener('click', async () => {
            if (playing) {
                pauseAll(false);
                return;
            }
            const run = ++session;
            playing = true;
            status.hidden = true;
            showButton();
            try {
                // Start every video in the user gesture, including on iOS.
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
            if (!playing || first.seeking || first.readyState < 2) return;
            videos.slice(1).forEach(video => {
                if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - first.currentTime) > 0.13) {
                    video.currentTime = first.currentTime;
                }
            });
        });
        videos.forEach(video => {
            video.addEventListener('pause', () => {
                if (playing && video.paused) pauseAll(video.ended || video.duration - video.currentTime < 0.12);
            });
            video.addEventListener('play', () => {
                if (!playing) resumeTime = 0;
            });
        });
        showButton();
    });
})();
