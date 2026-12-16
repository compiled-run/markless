let reads = 0;

export const cache = { maxAge: 60 };

export default () => Response.json({ reads: ++reads });
