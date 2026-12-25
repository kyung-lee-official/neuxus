import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { compile } from "@mdx-js/mdx";
import type { BunPlugin } from "bun";
import remarkGfm from "remark-gfm";

const mdxPlugin: BunPlugin = {
  name: "mdx",
  setup(build) {
    build.onLoad({ filter: /\.mdx$/ }, async (args) => {
      const source = await readFile(args.path, "utf8");
      const compiled = await compile(source, {
        development: false,
        jsxRuntime: "automatic",
        remarkPlugins: [remarkGfm],
      });

      return {
        contents: String(compiled),
        loader: "js",
        resolveDir: dirname(args.path),
      };
    });
  },
};

export default mdxPlugin;
