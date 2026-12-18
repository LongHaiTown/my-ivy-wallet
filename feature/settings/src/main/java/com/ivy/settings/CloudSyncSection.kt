package com.ivy.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.ivy.design.l0_system.UI
import com.ivy.design.l0_system.style

@Composable
fun CloudSyncSection(
    state: CloudSyncUiState,
    onSignIn: (email: String, password: String) -> Unit,
    onSignOut: () -> Unit,
    onSyncNow: () -> Unit,
    onPullFull: () -> Unit,
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(UI.colors.medium)
            .padding(16.dp),
    ) {
        Text(
            text = "Cloud Sync (Supabase)",
            style = UI.typo.b1.style(
                fontWeight = FontWeight.Bold,
                color = UI.colors.pureInverse,
            ),
        )

        Spacer(Modifier.height(6.dp))

        if (state.signedInEmail == null) {
            Text(
                text = "Đăng nhập tài khoản Supabase cá nhân để đồng bộ 2 chiều với Web Dashboard.",
                style = UI.typo.c.style(color = UI.colors.gray),
            )

            Spacer(Modifier.height(12.dp))

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                enabled = !state.isSyncing,
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(8.dp))

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Mật khẩu") },
                singleLine = true,
                enabled = !state.isSyncing,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(12.dp))

            Button(
                onClick = { onSignIn(email, password) },
                enabled = !state.isSyncing && email.isNotBlank() && password.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (state.isSyncing) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                    )
                    Spacer(Modifier.width(8.dp))
                }
                Text(if (state.isSyncing) "Đang đăng nhập..." else "Đăng nhập Supabase")
            }
        } else {
            Text(
                text = "Tài khoản: ${state.signedInEmail}",
                style = UI.typo.b2.style(
                    fontWeight = FontWeight.SemiBold,
                    color = UI.colors.pureInverse,
                ),
            )
            Text(
                text = "Lần đồng bộ gần nhất: ${state.lastSyncedAtText ?: "Chưa đồng bộ"}",
                style = UI.typo.c.style(color = UI.colors.gray),
            )

            Spacer(Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Button(
                    onClick = onSyncNow,
                    enabled = !state.isSyncing,
                    modifier = Modifier.weight(1f),
                ) {
                    if (state.isSyncing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                        )
                        Spacer(Modifier.width(6.dp))
                    }
                    Text("Sync ngay")
                }

                OutlinedButton(
                    onClick = onPullFull,
                    enabled = !state.isSyncing,
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Tải từ Cloud")
                }
            }

            Spacer(Modifier.height(8.dp))

            OutlinedButton(
                onClick = onSignOut,
                enabled = !state.isSyncing,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Đăng xuất Supabase")
            }
        }

        if (!state.statusMessage.isNullOrBlank()) {
            Spacer(Modifier.height(10.dp))
            Text(
                text = state.statusMessage,
                style = UI.typo.c.style(
                    color = if (state.isError) UI.colors.red else UI.colors.green,
                    fontWeight = FontWeight.Medium,
                ),
            )
        }
    }
}
