import { initTRPC, TRPCError } from "@trpc/server";
import { getServerPB, verifyUserToken } from "@/lib/db-server";

export const createTRPCContext = async (req?: Request) => {
  const auth = req?.headers.get("Authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;

  const [pb, userId] = await Promise.all([
    getServerPB(),
    token ? verifyUserToken(token) : null,
  ]);

  return { pb, userId };
};

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<TRPCContext>().create();

export const createTRPCRouter = t.router;
export const baseProcedure = t.procedure;

export const authedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required" });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
