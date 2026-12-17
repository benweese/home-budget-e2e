import { deflateSync } from "node:zlib";
import type { Locator, Page } from "@playwright/test";

/** The checksum a PNG chunk ends with (CRC-32 over its type and data). */
function crc32(bytes: Buffer): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
	const head = Buffer.alloc(4);
	head.writeUInt32BE(data.length);
	const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
	const tail = Buffer.alloc(4);
	tail.writeUInt32BE(crc32(body));
	return Buffer.concat([head, body, tail]);
}

/** A tiny real PNG made here (two colours side by side, so the page's crop and shrink have something to draw): never a photograph. */
export function tinyPng(width = 24, height = 12): Buffer {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 2, 0, 0, 0], 8);
	const rows: number[] = [];
	for (let y = 0; y < height; y += 1) {
		rows.push(0);
		for (let x = 0; x < width; x += 1) rows.push(...(x < width / 2 ? [59, 111, 212] : [245, 197, 66]));
	}
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(Buffer.from(rows))),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** The Account page's "Your avatar" card. */
export function avatarSection(page: Page): Locator {
	return page.getByRole("region", { name: "Your avatar", exact: true });
}

/** The avatar drawn in the Account page's name card (the one everyone else sees): an `<svg>` or, for a picture, an `<img>`. */
export function nameCardAvatar(page: Page): Locator {
	return page.getByRole("region", { name: "Name and role", exact: true }).locator("[data-avatar]");
}
