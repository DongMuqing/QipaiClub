package cn.chuanma.game;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;

final class TokenStore {
    private static final String ALIAS = "chuanma-local-token-v1";
    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static synchronized String execute(Context app, String action, JSONObject data) throws Exception {
        String id = UUID.fromString(data.getString("key")).toString();
        byte[] context = (id + "@" + data.getString("url")).getBytes(StandardCharsets.UTF_8);
        SharedPreferences prefs = app.getSharedPreferences("provider-secrets", Context.MODE_PRIVATE);
        if (action.equals("remove")) {
            if (!prefs.edit().remove(id).commit()) throw new IllegalStateException();
            return "";
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        if (action.equals("store")) {
            String token = data.getString("token");
            if (token.isEmpty() || token.length() > 8192) throw new IllegalArgumentException();
            cipher.init(Cipher.ENCRYPT_MODE, key());
            cipher.updateAAD(context);
            String value = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + "." +
                Base64.encodeToString(cipher.doFinal(token.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
            if (!prefs.edit().putString(id, value).commit()) throw new IllegalStateException();
        } else if (action.equals("load") && prefs.contains(id)) {
            String[] parts = prefs.getString(id, "").split("\\.");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
            cipher.updateAAD(context);
            return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
        }
        return "";
    }
}
