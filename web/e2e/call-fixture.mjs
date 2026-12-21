import { build } from "esbuild";

// Mount the real call UI and LiveKit hooks without a Clerk account or paid room.
export async function callFixture() {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(), loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { Room, RoomEvent, ConnectionState } from "livekit-client";
        import { PracticeCall } from "./src/app/practice/[id]/practice-call";
        navigator.mediaDevices.getUserMedia = async () => new MediaStream();
        const on = Room.prototype.on;
        Room.prototype.on = function(event, listener) {
          if (event === RoomEvent.Connected) {
            const connect = this.connect;
            this.connect = async (url, token, options) => {
              if (token !== "retry") return connect.call(this, url, token, options);
              this.state = ConnectionState.Connected;
              this.emit(RoomEvent.Connected);
              this.emit(RoomEvent.ConnectionStateChanged, this.state);
              document.body.dataset.joined = "true";
            };
          }
          return on.call(this, event, listener);
        };
        createRoot(document.getElementById("app")).render(
          <PracticeCall scenario={{id:"viva", title:"Viva", aiRole:"Examiner", defaultDurationMin:5}}
            sessionId="example" targetRole="Engineer" focus={null} />
        );
      `,
    },
    bundle: true, write: false, jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_API_URL": '""' },
    plugins: [{
      name: "test-shell",
      setup(b) {
        b.onResolve({ filter: /^(next\/(navigation|link)|@clerk\/nextjs)$/ }, ({ path }) => ({ path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
          contents: `export default "a";
            export const useAuth = () => ({ getToken: async () => null });
            export const useRouter = () => ({ refresh() {}, push: url => location.assign(url), replace: url => location.replace(url) });`,
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}
