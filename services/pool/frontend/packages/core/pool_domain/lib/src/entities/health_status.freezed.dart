// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'health_status.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$HealthCheck {

 CheckStatus get status; String? get message; int? get latencyMs;
/// Create a copy of HealthCheck
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<HealthCheck> get copyWith => _$HealthCheckCopyWithImpl<HealthCheck>(this as HealthCheck, _$identity);

  /// Serializes this HealthCheck to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is HealthCheck&&(identical(other.status, status) || other.status == status)&&(identical(other.message, message) || other.message == message)&&(identical(other.latencyMs, latencyMs) || other.latencyMs == latencyMs));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,status,message,latencyMs);

@override
String toString() {
  return 'HealthCheck(status: $status, message: $message, latencyMs: $latencyMs)';
}


}

/// @nodoc
abstract mixin class $HealthCheckCopyWith<$Res>  {
  factory $HealthCheckCopyWith(HealthCheck value, $Res Function(HealthCheck) _then) = _$HealthCheckCopyWithImpl;
@useResult
$Res call({
 CheckStatus status, String? message, int? latencyMs
});




}
/// @nodoc
class _$HealthCheckCopyWithImpl<$Res>
    implements $HealthCheckCopyWith<$Res> {
  _$HealthCheckCopyWithImpl(this._self, this._then);

  final HealthCheck _self;
  final $Res Function(HealthCheck) _then;

/// Create a copy of HealthCheck
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? status = null,Object? message = freezed,Object? latencyMs = freezed,}) {
  return _then(_self.copyWith(
status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as CheckStatus,message: freezed == message ? _self.message : message // ignore: cast_nullable_to_non_nullable
as String?,latencyMs: freezed == latencyMs ? _self.latencyMs : latencyMs // ignore: cast_nullable_to_non_nullable
as int?,
  ));
}

}


/// Adds pattern-matching-related methods to [HealthCheck].
extension HealthCheckPatterns on HealthCheck {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _HealthCheck value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _HealthCheck() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _HealthCheck value)  $default,){
final _that = this;
switch (_that) {
case _HealthCheck():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _HealthCheck value)?  $default,){
final _that = this;
switch (_that) {
case _HealthCheck() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( CheckStatus status,  String? message,  int? latencyMs)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _HealthCheck() when $default != null:
return $default(_that.status,_that.message,_that.latencyMs);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( CheckStatus status,  String? message,  int? latencyMs)  $default,) {final _that = this;
switch (_that) {
case _HealthCheck():
return $default(_that.status,_that.message,_that.latencyMs);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( CheckStatus status,  String? message,  int? latencyMs)?  $default,) {final _that = this;
switch (_that) {
case _HealthCheck() when $default != null:
return $default(_that.status,_that.message,_that.latencyMs);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _HealthCheck extends HealthCheck {
  const _HealthCheck({required this.status, this.message, this.latencyMs}): super._();
  factory _HealthCheck.fromJson(Map<String, dynamic> json) => _$HealthCheckFromJson(json);

@override final  CheckStatus status;
@override final  String? message;
@override final  int? latencyMs;

/// Create a copy of HealthCheck
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$HealthCheckCopyWith<_HealthCheck> get copyWith => __$HealthCheckCopyWithImpl<_HealthCheck>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$HealthCheckToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _HealthCheck&&(identical(other.status, status) || other.status == status)&&(identical(other.message, message) || other.message == message)&&(identical(other.latencyMs, latencyMs) || other.latencyMs == latencyMs));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,status,message,latencyMs);

@override
String toString() {
  return 'HealthCheck(status: $status, message: $message, latencyMs: $latencyMs)';
}


}

/// @nodoc
abstract mixin class _$HealthCheckCopyWith<$Res> implements $HealthCheckCopyWith<$Res> {
  factory _$HealthCheckCopyWith(_HealthCheck value, $Res Function(_HealthCheck) _then) = __$HealthCheckCopyWithImpl;
@override @useResult
$Res call({
 CheckStatus status, String? message, int? latencyMs
});




}
/// @nodoc
class __$HealthCheckCopyWithImpl<$Res>
    implements _$HealthCheckCopyWith<$Res> {
  __$HealthCheckCopyWithImpl(this._self, this._then);

  final _HealthCheck _self;
  final $Res Function(_HealthCheck) _then;

/// Create a copy of HealthCheck
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? status = null,Object? message = freezed,Object? latencyMs = freezed,}) {
  return _then(_HealthCheck(
status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as CheckStatus,message: freezed == message ? _self.message : message // ignore: cast_nullable_to_non_nullable
as String?,latencyMs: freezed == latencyMs ? _self.latencyMs : latencyMs // ignore: cast_nullable_to_non_nullable
as int?,
  ));
}


}


/// @nodoc
mixin _$HealthChecks {

 HealthCheck get node; HealthCheck get database; HealthCheck get redis; HealthCheck get templates;
/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$HealthChecksCopyWith<HealthChecks> get copyWith => _$HealthChecksCopyWithImpl<HealthChecks>(this as HealthChecks, _$identity);

  /// Serializes this HealthChecks to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is HealthChecks&&(identical(other.node, node) || other.node == node)&&(identical(other.database, database) || other.database == database)&&(identical(other.redis, redis) || other.redis == redis)&&(identical(other.templates, templates) || other.templates == templates));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,node,database,redis,templates);

@override
String toString() {
  return 'HealthChecks(node: $node, database: $database, redis: $redis, templates: $templates)';
}


}

/// @nodoc
abstract mixin class $HealthChecksCopyWith<$Res>  {
  factory $HealthChecksCopyWith(HealthChecks value, $Res Function(HealthChecks) _then) = _$HealthChecksCopyWithImpl;
@useResult
$Res call({
 HealthCheck node, HealthCheck database, HealthCheck redis, HealthCheck templates
});


$HealthCheckCopyWith<$Res> get node;$HealthCheckCopyWith<$Res> get database;$HealthCheckCopyWith<$Res> get redis;$HealthCheckCopyWith<$Res> get templates;

}
/// @nodoc
class _$HealthChecksCopyWithImpl<$Res>
    implements $HealthChecksCopyWith<$Res> {
  _$HealthChecksCopyWithImpl(this._self, this._then);

  final HealthChecks _self;
  final $Res Function(HealthChecks) _then;

/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? node = null,Object? database = null,Object? redis = null,Object? templates = null,}) {
  return _then(_self.copyWith(
node: null == node ? _self.node : node // ignore: cast_nullable_to_non_nullable
as HealthCheck,database: null == database ? _self.database : database // ignore: cast_nullable_to_non_nullable
as HealthCheck,redis: null == redis ? _self.redis : redis // ignore: cast_nullable_to_non_nullable
as HealthCheck,templates: null == templates ? _self.templates : templates // ignore: cast_nullable_to_non_nullable
as HealthCheck,
  ));
}
/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get node {
  
  return $HealthCheckCopyWith<$Res>(_self.node, (value) {
    return _then(_self.copyWith(node: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get database {
  
  return $HealthCheckCopyWith<$Res>(_self.database, (value) {
    return _then(_self.copyWith(database: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get redis {
  
  return $HealthCheckCopyWith<$Res>(_self.redis, (value) {
    return _then(_self.copyWith(redis: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get templates {
  
  return $HealthCheckCopyWith<$Res>(_self.templates, (value) {
    return _then(_self.copyWith(templates: value));
  });
}
}


/// Adds pattern-matching-related methods to [HealthChecks].
extension HealthChecksPatterns on HealthChecks {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _HealthChecks value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _HealthChecks() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _HealthChecks value)  $default,){
final _that = this;
switch (_that) {
case _HealthChecks():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _HealthChecks value)?  $default,){
final _that = this;
switch (_that) {
case _HealthChecks() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( HealthCheck node,  HealthCheck database,  HealthCheck redis,  HealthCheck templates)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _HealthChecks() when $default != null:
return $default(_that.node,_that.database,_that.redis,_that.templates);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( HealthCheck node,  HealthCheck database,  HealthCheck redis,  HealthCheck templates)  $default,) {final _that = this;
switch (_that) {
case _HealthChecks():
return $default(_that.node,_that.database,_that.redis,_that.templates);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( HealthCheck node,  HealthCheck database,  HealthCheck redis,  HealthCheck templates)?  $default,) {final _that = this;
switch (_that) {
case _HealthChecks() when $default != null:
return $default(_that.node,_that.database,_that.redis,_that.templates);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _HealthChecks extends HealthChecks {
  const _HealthChecks({required this.node, required this.database, required this.redis, required this.templates}): super._();
  factory _HealthChecks.fromJson(Map<String, dynamic> json) => _$HealthChecksFromJson(json);

@override final  HealthCheck node;
@override final  HealthCheck database;
@override final  HealthCheck redis;
@override final  HealthCheck templates;

/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$HealthChecksCopyWith<_HealthChecks> get copyWith => __$HealthChecksCopyWithImpl<_HealthChecks>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$HealthChecksToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _HealthChecks&&(identical(other.node, node) || other.node == node)&&(identical(other.database, database) || other.database == database)&&(identical(other.redis, redis) || other.redis == redis)&&(identical(other.templates, templates) || other.templates == templates));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,node,database,redis,templates);

@override
String toString() {
  return 'HealthChecks(node: $node, database: $database, redis: $redis, templates: $templates)';
}


}

/// @nodoc
abstract mixin class _$HealthChecksCopyWith<$Res> implements $HealthChecksCopyWith<$Res> {
  factory _$HealthChecksCopyWith(_HealthChecks value, $Res Function(_HealthChecks) _then) = __$HealthChecksCopyWithImpl;
@override @useResult
$Res call({
 HealthCheck node, HealthCheck database, HealthCheck redis, HealthCheck templates
});


@override $HealthCheckCopyWith<$Res> get node;@override $HealthCheckCopyWith<$Res> get database;@override $HealthCheckCopyWith<$Res> get redis;@override $HealthCheckCopyWith<$Res> get templates;

}
/// @nodoc
class __$HealthChecksCopyWithImpl<$Res>
    implements _$HealthChecksCopyWith<$Res> {
  __$HealthChecksCopyWithImpl(this._self, this._then);

  final _HealthChecks _self;
  final $Res Function(_HealthChecks) _then;

/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? node = null,Object? database = null,Object? redis = null,Object? templates = null,}) {
  return _then(_HealthChecks(
node: null == node ? _self.node : node // ignore: cast_nullable_to_non_nullable
as HealthCheck,database: null == database ? _self.database : database // ignore: cast_nullable_to_non_nullable
as HealthCheck,redis: null == redis ? _self.redis : redis // ignore: cast_nullable_to_non_nullable
as HealthCheck,templates: null == templates ? _self.templates : templates // ignore: cast_nullable_to_non_nullable
as HealthCheck,
  ));
}

/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get node {
  
  return $HealthCheckCopyWith<$Res>(_self.node, (value) {
    return _then(_self.copyWith(node: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get database {
  
  return $HealthCheckCopyWith<$Res>(_self.database, (value) {
    return _then(_self.copyWith(database: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get redis {
  
  return $HealthCheckCopyWith<$Res>(_self.redis, (value) {
    return _then(_self.copyWith(redis: value));
  });
}/// Create a copy of HealthChecks
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthCheckCopyWith<$Res> get templates {
  
  return $HealthCheckCopyWith<$Res>(_self.templates, (value) {
    return _then(_self.copyWith(templates: value));
  });
}
}


/// @nodoc
mixin _$HealthStatus {

 HealthState get status; HealthChecks get checks; int get uptime; String get version;
/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$HealthStatusCopyWith<HealthStatus> get copyWith => _$HealthStatusCopyWithImpl<HealthStatus>(this as HealthStatus, _$identity);

  /// Serializes this HealthStatus to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is HealthStatus&&(identical(other.status, status) || other.status == status)&&(identical(other.checks, checks) || other.checks == checks)&&(identical(other.uptime, uptime) || other.uptime == uptime)&&(identical(other.version, version) || other.version == version));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,status,checks,uptime,version);

@override
String toString() {
  return 'HealthStatus(status: $status, checks: $checks, uptime: $uptime, version: $version)';
}


}

/// @nodoc
abstract mixin class $HealthStatusCopyWith<$Res>  {
  factory $HealthStatusCopyWith(HealthStatus value, $Res Function(HealthStatus) _then) = _$HealthStatusCopyWithImpl;
@useResult
$Res call({
 HealthState status, HealthChecks checks, int uptime, String version
});


$HealthChecksCopyWith<$Res> get checks;

}
/// @nodoc
class _$HealthStatusCopyWithImpl<$Res>
    implements $HealthStatusCopyWith<$Res> {
  _$HealthStatusCopyWithImpl(this._self, this._then);

  final HealthStatus _self;
  final $Res Function(HealthStatus) _then;

/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? status = null,Object? checks = null,Object? uptime = null,Object? version = null,}) {
  return _then(_self.copyWith(
status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as HealthState,checks: null == checks ? _self.checks : checks // ignore: cast_nullable_to_non_nullable
as HealthChecks,uptime: null == uptime ? _self.uptime : uptime // ignore: cast_nullable_to_non_nullable
as int,version: null == version ? _self.version : version // ignore: cast_nullable_to_non_nullable
as String,
  ));
}
/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthChecksCopyWith<$Res> get checks {
  
  return $HealthChecksCopyWith<$Res>(_self.checks, (value) {
    return _then(_self.copyWith(checks: value));
  });
}
}


/// Adds pattern-matching-related methods to [HealthStatus].
extension HealthStatusPatterns on HealthStatus {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _HealthStatus value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _HealthStatus() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _HealthStatus value)  $default,){
final _that = this;
switch (_that) {
case _HealthStatus():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _HealthStatus value)?  $default,){
final _that = this;
switch (_that) {
case _HealthStatus() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( HealthState status,  HealthChecks checks,  int uptime,  String version)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _HealthStatus() when $default != null:
return $default(_that.status,_that.checks,_that.uptime,_that.version);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( HealthState status,  HealthChecks checks,  int uptime,  String version)  $default,) {final _that = this;
switch (_that) {
case _HealthStatus():
return $default(_that.status,_that.checks,_that.uptime,_that.version);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( HealthState status,  HealthChecks checks,  int uptime,  String version)?  $default,) {final _that = this;
switch (_that) {
case _HealthStatus() when $default != null:
return $default(_that.status,_that.checks,_that.uptime,_that.version);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _HealthStatus extends HealthStatus {
  const _HealthStatus({required this.status, required this.checks, required this.uptime, required this.version}): super._();
  factory _HealthStatus.fromJson(Map<String, dynamic> json) => _$HealthStatusFromJson(json);

@override final  HealthState status;
@override final  HealthChecks checks;
@override final  int uptime;
@override final  String version;

/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$HealthStatusCopyWith<_HealthStatus> get copyWith => __$HealthStatusCopyWithImpl<_HealthStatus>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$HealthStatusToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _HealthStatus&&(identical(other.status, status) || other.status == status)&&(identical(other.checks, checks) || other.checks == checks)&&(identical(other.uptime, uptime) || other.uptime == uptime)&&(identical(other.version, version) || other.version == version));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,status,checks,uptime,version);

@override
String toString() {
  return 'HealthStatus(status: $status, checks: $checks, uptime: $uptime, version: $version)';
}


}

/// @nodoc
abstract mixin class _$HealthStatusCopyWith<$Res> implements $HealthStatusCopyWith<$Res> {
  factory _$HealthStatusCopyWith(_HealthStatus value, $Res Function(_HealthStatus) _then) = __$HealthStatusCopyWithImpl;
@override @useResult
$Res call({
 HealthState status, HealthChecks checks, int uptime, String version
});


@override $HealthChecksCopyWith<$Res> get checks;

}
/// @nodoc
class __$HealthStatusCopyWithImpl<$Res>
    implements _$HealthStatusCopyWith<$Res> {
  __$HealthStatusCopyWithImpl(this._self, this._then);

  final _HealthStatus _self;
  final $Res Function(_HealthStatus) _then;

/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? status = null,Object? checks = null,Object? uptime = null,Object? version = null,}) {
  return _then(_HealthStatus(
status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as HealthState,checks: null == checks ? _self.checks : checks // ignore: cast_nullable_to_non_nullable
as HealthChecks,uptime: null == uptime ? _self.uptime : uptime // ignore: cast_nullable_to_non_nullable
as int,version: null == version ? _self.version : version // ignore: cast_nullable_to_non_nullable
as String,
  ));
}

/// Create a copy of HealthStatus
/// with the given fields replaced by the non-null parameter values.
@override
@pragma('vm:prefer-inline')
$HealthChecksCopyWith<$Res> get checks {
  
  return $HealthChecksCopyWith<$Res>(_self.checks, (value) {
    return _then(_self.copyWith(checks: value));
  });
}
}

// dart format on
