package com.etc.mvgr;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    Uri url = request != null ? request.getUrl() : null;
                    if (url != null && "localhost".equalsIgnoreCase(url.getHost())) {
                        String path = url.getPath();
                        if (path != null && !path.isEmpty() && !"/".equals(path)) {
                            String trimmed = path.endsWith("/") ? path.substring(0, path.length() - 1) : path;
                            String lastSegment = trimmed.contains("/") ? trimmed.substring(trimmed.lastIndexOf('/') + 1) : trimmed;
                            if (!lastSegment.isEmpty() && !lastSegment.contains(".")) {
                                String clean = trimmed.startsWith("/") ? trimmed.substring(1) : trimmed;
                                String assetCandidate = "public/" + clean + "/index.html";
                                if (assetExists(assetCandidate)) {
                                    Uri rewritten = url.buildUpon().path("/" + clean + "/index.html").build();
                                    WebResourceRequest wrapped = new WebResourceRequest() {
                                        @Override
                                        public Uri getUrl() {
                                            return rewritten;
                                        }

                                        @Override
                                        public boolean isForMainFrame() {
                                            return request.isForMainFrame();
                                        }

                                        @Override
                                        public boolean isRedirect() {
                                            return request.isRedirect();
                                        }

                                        @Override
                                        public boolean hasGesture() {
                                            return request.hasGesture();
                                        }

                                        @Override
                                        public String getMethod() {
                                            return request.getMethod();
                                        }

                                        @Override
                                        public Map<String, String> getRequestHeaders() {
                                            return request.getRequestHeaders();
                                        }
                                    };
                                    return super.shouldInterceptRequest(view, wrapped);
                                }
                            }
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            });
        }
    }

    private boolean assetExists(String assetPath) {
        try (InputStream is = getAssets().open(assetPath)) {
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }
}
