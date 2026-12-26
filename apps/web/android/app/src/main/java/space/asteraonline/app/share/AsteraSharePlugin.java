package space.asteraonline.app.share;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * A BATTLE'S FILM, SHARED (owner 2026-12-25).
 *
 * - {@code begin}, {@code append}: the film the page made, written down piece by piece in the app's cache. One is kept.
 * - {@code share}: X's own composer with the film and the words in it (tried with X 12.53). X also takes videos into a
 *   chat, so without the composer's name Android would first ask which. Should X rename it, or not be there, the phone's
 *   own list opens instead; the answer says which.
 * - {@code visitX}: X itself, where the post and its link are.
 * - {@code pasted}: the link of a post on X, if the clipboard holds one.
 */
@CapacitorPlugin(name = "AsteraShare")
public final class AsteraSharePlugin extends Plugin {
    private static final String X = "com.twitter.android";
    private static final String X_COMPOSER = "com.twitter.composer.ComposerActivity";

    private File film() {
        return new File(new File(getContext().getCacheDir(), "share"), "astera-battle.mp4");
    }

    @PluginMethod
    public void begin(PluginCall call) {
        File film = film();
        File folder = film.getParentFile();
        if ((folder != null && !folder.isDirectory() && !folder.mkdirs()) || (film.exists() && !film.delete())) {
            call.reject("NO_ROOM");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void append(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("NO_DATA");
            return;
        }
        try (FileOutputStream out = new FileOutputStream(film(), true)) {
            out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException broken) {
            call.reject("NO_ROOM", broken);
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text", "");
        File film = film();
        if (!film.exists()) {
            call.reject("NO_FILM");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", film);
            // The intent's own permission ends as X's composer closes, and X sends the post after that, in the background.
            getContext().grantUriPermission(X, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent send = new Intent(Intent.ACTION_SEND).setType("video/mp4")
                .putExtra(Intent.EXTRA_TEXT, text)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, uri));
            if ("x".equals(call.getString("to")) && openX(send)) {
                opened(call, "x");
                return;
            }
            getActivity().startActivity(Intent.createChooser(send, null));
            opened(call, "any");
        } catch (RuntimeException refused) {
            // Left alone it would close the app.
            call.reject("NOT_OPENED", refused);
        }
    }

    private boolean openX(Intent send) {
        try {
            getActivity().startActivity(new Intent(send).setClassName(X, X_COMPOSER));
            return true;
        } catch (ActivityNotFoundException | SecurityException renamed) {
            return false;
        }
    }

    @PluginMethod
    public void visitX(PluginCall call) {
        Intent app = getContext().getPackageManager().getLaunchIntentForPackage(X);
        try {
            getActivity().startActivity(app != null ? app : new Intent(Intent.ACTION_VIEW, Uri.parse("https://x.com")));
            call.resolve();
        } catch (RuntimeException refused) {
            call.reject("NOT_OPENED", refused);
        }
    }

    @PluginMethod
    public void pasted(PluginCall call) {
        whenInFront(() -> read(call), 10);
    }

    /** Android shows the clipboard only to the window in front, which the game is a moment after it comes back from X. */
    private void whenInFront(Runnable then, int looks) {
        if (looks == 0 || getActivity().hasWindowFocus()) then.run();
        else getActivity().getWindow().getDecorView().postDelayed(() -> whenInFront(then, looks - 1), 100);
    }

    private void read(PluginCall call) {
        ClipboardManager board = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        // Its age is asked first: Android tells the player each time the clipboard itself is read.
        ClipDescription about = board == null ? null : board.getPrimaryClipDescription();
        long copiedAt = about == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O ? 0 : about.getTimestamp();
        ClipData held = about == null || !ShareRules.mayRead(copiedAt, call.getLong("since")) ? null : board.getPrimaryClip();
        CharSequence text = held == null || held.getItemCount() == 0 ? null : held.getItemAt(0).coerceToText(getContext());
        String link = ShareRules.postLink(text == null ? null : text.toString());
        JSObject result = new JSObject();
        result.put("link", link == null ? JSObject.NULL : link);
        call.resolve(result);
    }

    private static void opened(PluginCall call, String what) {
        JSObject result = new JSObject();
        result.put("opened", what);
        call.resolve(result);
    }
}
