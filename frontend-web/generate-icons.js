const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const input = path.join(__dirname, 'public/logo_jbook.jpg');
const outputDir = path.join(__dirname, 'public');
const faviconPath = path.join(__dirname, 'app/favicon.ico');
const logoCrop = { left: 170, top: 171, width: 684, height: 684 };

function createIco(images) {
    const header = Buffer.alloc(6 + images.length * 16);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);

    let offset = header.length;
    const entries = images.map(({ size, data }, index) => {
        const entryOffset = 6 + index * 16;
        header.writeUInt8(size === 256 ? 0 : size, entryOffset);
        header.writeUInt8(size === 256 ? 0 : size, entryOffset + 1);
        header.writeUInt8(0, entryOffset + 2);
        header.writeUInt8(0, entryOffset + 3);
        header.writeUInt16LE(1, entryOffset + 4);
        header.writeUInt16LE(32, entryOffset + 6);
        header.writeUInt32LE(data.length, entryOffset + 8);
        header.writeUInt32LE(offset, entryOffset + 12);
        offset += data.length;
        return data;
    });

    return Buffer.concat([header, ...entries]);
}

async function generateIcons() {
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const faviconImages = [];
    for (const size of [16, 32, 192, 512]) {
        const mask = Buffer.from(
            `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg"><rect width="${size}" height="${size}" rx="${Math.round(size * 0.21)}" fill="white"/></svg>`
        );
        const resizedLogo = await sharp(input).extract(logoCrop).resize(size, size).png().toBuffer();
        const maskedLogo = await sharp(resizedLogo)
            .composite([{ input: mask, blend: 'dest-in' }])
            .png()
            .toBuffer();

        const icon = await sharp({
            create: { width: size, height: size, channels: 3, background: '#172978' },
        })
            .composite([{ input: maskedLogo }])
            .png()
            .toBuffer();
        await fs.promises.writeFile(path.join(outputDir, `icon-${size}.png`), icon);

        if (size <= 32) {
            faviconImages.push({ size, data: icon });
        }
    }

    await fs.promises.writeFile(faviconPath, createIco(faviconImages));
    console.log('Icons generated successfully!');
}

generateIcons().catch(console.error);
