(function () {
    const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=43.2383&longitude=76.945&current=weather_code,rain,showers,snowfall&timezone=Asia%2FAlmaty';
    const WEATHER_REFRESH_MS = 30 * 60 * 1000;
    const SNOW_BUILD_INTERVAL_MS = 20 * 1000;
    const MAX_SNOW_DEPTH_PX = 92;
    const SNOW_CODES = new Set([68, 69, 71, 72, 73, 74, 75, 76, 77, 85, 86]);
    const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 68, 69, 80, 81, 82, 95, 96, 99]);

    const effects = document.createElement('div');
    effects.className = 'weather-effects';
    effects.setAttribute('aria-hidden', 'true');

    const snowLayer = document.createElement('div');
    snowLayer.className = 'weather-snow';
    const rainLayer = document.createElement('div');
    rainLayer.className = 'weather-rain';
    const snowdrifts = document.createElement('div');
    snowdrifts.className = 'weather-snowdrifts';
    effects.append(snowLayer, rainLayer, snowdrifts);
    document.body.append(effects);

    let snowDepth = 0;

    function addParticles(layer, className, count, configure) {
        const fragment = document.createDocumentFragment();

        for (let i = 0; i < count; i += 1) {
            const particle = document.createElement('span');
            particle.className = className;
            configure(particle);
            fragment.append(particle);
        }

        layer.replaceChildren(fragment);
    }

    function setWeather(current) {
        const code = Number(current.weather_code);
        const snowfall = Number(current.snowfall) || 0;
        const rain = Number(current.rain) || 0;
        const showers = Number(current.showers) || 0;
        const hasSnow = SNOW_CODES.has(code) || snowfall > 0;
        const hasRain = RAIN_CODES.has(code) || rain > 0 || showers > 0;

        effects.classList.toggle('has-snow', hasSnow);
        effects.classList.toggle('has-rain', hasRain);

        if (hasSnow) {
            snowDepth = Math.max(snowDepth, 16);
            effects.style.setProperty('--snow-depth', snowDepth + 'px');
            addParticles(snowLayer, 'weather-snowflake', 58, function (flake) {
                const duration = 6 + Math.random() * 10;
                flake.style.setProperty('--weather-left', Math.random() * 100 + '%');
                flake.style.setProperty('--weather-size', 2 + Math.random() * 4 + 'px');
                flake.style.setProperty('--weather-duration', duration + 's');
                flake.style.setProperty('--weather-delay', -Math.random() * duration + 's');
                flake.style.setProperty('--weather-drift', Math.round(Math.random() * 120 - 60) + 'px');
            });
        } else {
            snowDepth = 0;
            effects.style.setProperty('--snow-depth', '0px');
            snowLayer.replaceChildren();
        }

        if (hasRain) {
            addParticles(rainLayer, 'weather-raindrop', 54, function (drop) {
                const duration = 0.55 + Math.random() * 0.7;
                drop.style.setProperty('--weather-left', Math.random() * 100 + '%');
                drop.style.setProperty('--weather-size', 12 + Math.random() * 15 + 'px');
                drop.style.setProperty('--weather-duration', duration + 's');
                drop.style.setProperty('--weather-delay', -Math.random() * duration + 's');
                drop.style.setProperty('--weather-drift', Math.round(Math.random() * 60 - 30) + 'px');
            });
        } else {
            rainLayer.replaceChildren();
        }
    }

    async function updateWeather() {
        try {
            const response = await fetch(WEATHER_URL, { cache: 'no-store' });
            if (!response.ok) {
                throw new Error('Погодный сервис ответил со статусом ' + response.status);
            }

            const data = await response.json();
            if (!data.current || !Number.isFinite(Number(data.current.weather_code))) {
                throw new Error('Погодный сервис вернул неполные текущие условия.');
            }

            setWeather(data.current);
        } catch (error) {
            console.warn('Не удалось обновить погодные эффекты; отображение оставлено без изменений.', error);
        }
    }

    updateWeather();
    window.setInterval(updateWeather, WEATHER_REFRESH_MS);

    window.setInterval(function () {
        if (!effects.classList.contains('has-snow')) return;
        snowDepth = Math.min(MAX_SNOW_DEPTH_PX, snowDepth + 1);
        effects.style.setProperty('--snow-depth', snowDepth + 'px');
    }, SNOW_BUILD_INTERVAL_MS);
})();
